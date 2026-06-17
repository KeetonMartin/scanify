export type Point = {
  x: number;
  y: number;
};

export type OcrLine = {
  id: string;
  text: string;
  score: number;
  poly: Point[];
};

export type OcrMetrics = {
  detectedBoxes: number;
  recognizedCount: number;
  totalMs: number;
  backend: string;
};

export type OcrScan = {
  image: {
    width: number;
    height: number;
    dataUrl: string;
  };
  lines: OcrLine[];
  metrics: OcrMetrics;
  scannedAt: string;
};

export type OcrStatus = {
  phase: "idle" | "loading" | "ready" | "scanning" | "done" | "error";
  message: string;
};
