import type { OcrLine, OcrMetrics, OcrScan, OcrStatus, Point } from "./types";

type PaddleOcrInstance = {
  predict: (
    image: Blob,
    params?: Record<string, unknown>,
  ) => Promise<
    Array<{
      image: { width: number; height: number };
      items?: unknown[];
      metrics?: unknown;
      runtime?: unknown;
    }>
  >;
  dispose: () => void;
};

let clientPromise: Promise<PaddleOcrInstance> | null = null;

const update = (onStatus: (status: OcrStatus) => void, status: OcrStatus) => {
  onStatus(status);
};

export const getOcrClient = (onStatus: (status: OcrStatus) => void) => {
  if (!clientPromise) {
    update(onStatus, {
      phase: "loading",
      message: "Loading PP-OCRv6 tiny models",
    });

    clientPromise = import("@paddleocr/paddleocr-js").then(({ PaddleOCR }) => {
      return PaddleOCR.create({
        textDetectionModelName: "PP-OCRv6_tiny_det",
        textRecognitionModelName: "PP-OCRv6_tiny_rec",
        worker: true,
        ortOptions: {
          backend: "wasm",
          wasmPaths: "https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/",
          numThreads: 1,
          simd: true,
        },
      }).then((client) => {
        update(onStatus, {
          phase: "ready",
          message: "PP-OCRv6 tiny is ready",
        });
        return client;
      });
    });
  }

  return clientPromise;
};

export const scanImage = async (
  file: Blob,
  dataUrl: string,
  onStatus: (status: OcrStatus) => void,
): Promise<OcrScan> => {
  const client = await getOcrClient(onStatus);

  update(onStatus, {
    phase: "scanning",
    message: "Finding text",
  });

  const [result] = await client.predict(file, {
    textDetLimitSideLen: 960,
    textDetLimitType: "max",
    textRecScoreThresh: 0.35,
  });

  const lines = normalizeLines(result.items ?? []);
  const metrics = normalizeMetrics(result.metrics, result.runtime);

  update(onStatus, {
    phase: "done",
    message: `${lines.length} text ${lines.length === 1 ? "line" : "lines"} found`,
  });

  return {
    image: {
      width: result.image.width,
      height: result.image.height,
      dataUrl,
    },
    lines,
    metrics,
    scannedAt: new Date().toISOString(),
  };
};

const normalizeLines = (items: unknown[]): OcrLine[] =>
  items
    .map((item, index) => {
      const value = item as {
        text?: unknown;
        score?: unknown;
        poly?: unknown;
      };
      const text = typeof value.text === "string" ? value.text.trim() : "";
      if (!text) {
        return null;
      }

      return {
        id: `${index}-${text.slice(0, 16)}`,
        text,
        score: typeof value.score === "number" ? value.score : 0,
        poly: normalizePoly(value.poly),
      };
    })
    .filter((line): line is OcrLine => Boolean(line));

const normalizePoly = (poly: unknown): Point[] => {
  if (!Array.isArray(poly)) {
    return [];
  }

  return poly
    .map((point) => {
      if (Array.isArray(point) && point.length >= 2) {
        return { x: Number(point[0]), y: Number(point[1]) };
      }

      if (
        point &&
        typeof point === "object" &&
        "x" in point &&
        "y" in point
      ) {
        const candidate = point as { x: unknown; y: unknown };
        return { x: Number(candidate.x), y: Number(candidate.y) };
      }

      return null;
    })
    .filter((point): point is Point => {
      if (!point) {
        return false;
      }
      return Number.isFinite(point.x) && Number.isFinite(point.y);
    });
};

const normalizeMetrics = (metrics: unknown, runtime: unknown): OcrMetrics => {
  const metricValue = metrics as {
    detectedBoxes?: unknown;
    recognizedCount?: unknown;
    totalMs?: unknown;
  };
  const runtimeValue = runtime as {
    backend?: unknown;
    requestedBackend?: unknown;
  };

  return {
    detectedBoxes:
      typeof metricValue?.detectedBoxes === "number" ? metricValue.detectedBoxes : 0,
    recognizedCount:
      typeof metricValue?.recognizedCount === "number" ? metricValue.recognizedCount : 0,
    totalMs: typeof metricValue?.totalMs === "number" ? metricValue.totalMs : 0,
    backend:
      typeof runtimeValue?.backend === "string"
        ? runtimeValue.backend
        : typeof runtimeValue?.requestedBackend === "string"
          ? runtimeValue.requestedBackend
          : "wasm",
  };
};

export const disposeOcrClient = async () => {
  const client = await clientPromise;
  client?.dispose();
  clientPromise = null;
};
