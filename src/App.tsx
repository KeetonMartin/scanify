import {
  Camera,
  Check,
  Copy,
  Eraser,
  FileImage,
  ImageUp,
  LoaderCircle,
  Play,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { extractActions } from "./actions/extractActions";
import type { QuickAction } from "./actions/types";
import { scanImage } from "./ocr/paddleClient";
import type { OcrScan, OcrStatus } from "./ocr/types";
import {
  clearHistory,
  loadHistory,
  saveHistoryItem,
  type HistoryItem,
} from "./storage/history";
import { blobToDataUrl, captureVideoFrame } from "./utils/file";

type InputMode = "camera" | "upload";

const initialStatus: OcrStatus = {
  phase: "idle",
  message: "Ready",
};

function App() {
  const [mode, setMode] = useState<InputMode>("upload");
  const [status, setStatus] = useState<OcrStatus>(initialStatus);
  const [scan, setScan] = useState<OcrScan | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const busy = status.phase === "loading" || status.phase === "scanning";
  const actions = useMemo(() => extractActions(scan?.lines ?? []), [scan]);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video && cameraStream) {
      video.srcObject = cameraStream;
    }
  }, [cameraStream]);

  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraStream]);

  const startCamera = async () => {
    setMode("camera");
    setCameraError("");

    if (cameraStream) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      setCameraStream(stream);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Camera is unavailable.");
    }
  };

  const handleScanBlob = async (blob: Blob) => {
    try {
      const dataUrl = await blobToDataUrl(blob);
      const nextScan = await scanImage(blob, dataUrl, setStatus);
      setScan(nextScan);
      setHistory(saveHistoryItem(nextScan));
    } catch (error) {
      setStatus({
        phase: "error",
        message: error instanceof Error ? error.message : "Scan failed",
      });
    }
  };

  const handleFiles = async (files: FileList | File[]) => {
    const file = Array.from(files).find((candidate) => candidate.type.startsWith("image/"));
    if (!file) {
      setStatus({ phase: "error", message: "Choose an image file" });
      return;
    }
    await handleScanBlob(file);
  };

  const capture = async () => {
    if (!videoRef.current) {
      return;
    }
    const blob = await captureVideoFrame(videoRef.current);
    await handleScanBlob(blob);
  };

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(""), 1400);
  };

  const clearScans = () => {
    clearHistory();
    setHistory([]);
  };

  const loadPastScan = (item: HistoryItem) => {
    const { id: _id, title: _title, ...pastScan } = item;
    setScan(pastScan);
    setStatus({ phase: "done", message: `${pastScan.lines.length} lines restored` });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <ScanLine size={22} />
          </div>
          <div>
            <h1>Scanify</h1>
            <p>PP-OCRv6 tiny</p>
          </div>
        </div>
        <div className="privacy-pill">
          <ShieldCheck size={16} />
          <span>On-device OCR</span>
        </div>
      </header>

      <main className="workspace">
        <section className="scanner-panel" aria-label="Scanner">
          <div className="mode-row" role="tablist" aria-label="Input mode">
            <button
              className={mode === "upload" ? "mode-button active" : "mode-button"}
              type="button"
              onClick={() => setMode("upload")}
            >
              <ImageUp size={18} />
              <span>Upload</span>
            </button>
            <button
              className={mode === "camera" ? "mode-button active" : "mode-button"}
              type="button"
              onClick={startCamera}
            >
              <Camera size={18} />
              <span>Camera</span>
            </button>
          </div>

          <div
            className={isDragging ? "capture-stage dragging" : "capture-stage"}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              void handleFiles(event.dataTransfer.files);
            }}
          >
            {mode === "camera" ? (
              <div className="camera-frame">
                {cameraStream ? (
                  <video ref={videoRef} autoPlay playsInline muted />
                ) : (
                  <button className="empty-capture" type="button" onClick={startCamera}>
                    <Camera size={34} />
                    <span>Start camera</span>
                  </button>
                )}
                {cameraError ? <p className="camera-error">{cameraError}</p> : null}
              </div>
            ) : (
              <button
                className="empty-capture"
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileImage size={36} />
                <span>Drop or choose image</span>
              </button>
            )}

            {scan ? <OcrOverlay scan={scan} /> : null}
            {busy ? (
              <div className="busy-layer" aria-live="polite">
                <LoaderCircle className="spin" size={32} />
                <span>{status.message}</span>
              </div>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            className="hidden-input"
            type="file"
            accept="image/*"
            onChange={(event) => {
              if (event.currentTarget.files) {
                void handleFiles(event.currentTarget.files);
              }
            }}
          />

          <div className="scan-controls">
            {mode === "camera" ? (
              <button
                className="primary-button"
                type="button"
                onClick={() => void capture()}
                disabled={!cameraStream || busy}
              >
                <Play size={18} />
                <span>Scan frame</span>
              </button>
            ) : (
              <button
                className="primary-button"
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                <ImageUp size={18} />
                <span>Choose image</span>
              </button>
            )}
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setScan(null);
                setStatus(initialStatus);
              }}
              disabled={busy}
            >
              <RotateCcw size={18} />
              <span>Reset</span>
            </button>
          </div>
        </section>

        <aside className="results-panel" aria-label="Scan results">
          <div className="status-strip" data-phase={status.phase}>
            {status.phase === "done" ? <Check size={18} /> : <Sparkles size={18} />}
            <span>{status.message}</span>
          </div>

          <section className="result-section">
            <div className="section-heading">
              <h2>Actions</h2>
              <span>{actions.length}</span>
            </div>
            <div className="action-grid">
              {actions.length ? (
                actions.map((action) => (
                  <ActionButton
                    key={action.id}
                    action={action}
                    copied={copiedId === action.id}
                    onCopy={copyText}
                  />
                ))
              ) : (
                <p className="empty-result">Scan an image with text.</p>
              )}
            </div>
          </section>

          <section className="result-section">
            <div className="section-heading">
              <h2>Text</h2>
              <span>{scan?.lines.length ?? 0}</span>
            </div>
            <div className="text-list">
              {scan?.lines.length ? (
                scan.lines.map((line) => (
                  <div className="text-row" key={line.id}>
                    <p>{line.text}</p>
                    <button
                      type="button"
                      aria-label={`Copy ${line.text}`}
                      onClick={() => void copyText(line.id, line.text)}
                    >
                      {copiedId === line.id ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                ))
              ) : (
                <p className="empty-result">No recognized lines yet.</p>
              )}
            </div>
          </section>

          <section className="result-section">
            <div className="section-heading">
              <h2>Recent</h2>
              <button className="icon-text" type="button" onClick={clearScans}>
                <Eraser size={15} />
                <span>Clear</span>
              </button>
            </div>
            <div className="history-list">
              {history.length ? (
                history.map((item) => (
                  <button
                    className="history-item"
                    key={item.id}
                    type="button"
                    onClick={() => loadPastScan(item)}
                  >
                    <img src={item.image.dataUrl} alt="" />
                    <span>{item.title}</span>
                  </button>
                ))
              ) : (
                <p className="empty-result">Recent scans stay in this browser.</p>
              )}
            </div>
          </section>

          {scan ? (
            <div className="metrics">
              <span>{Math.round(scan.metrics.totalMs)} ms</span>
              <span>{scan.metrics.backend}</span>
              <span>{scan.metrics.recognizedCount} recognized</span>
            </div>
          ) : null}
        </aside>
      </main>
    </div>
  );
}

function OcrOverlay({ scan }: { scan: OcrScan }) {
  return (
    <div className="image-layer">
      <img src={scan.image.dataUrl} alt="Current scan" />
      <svg
        className="box-overlay"
        viewBox={`0 0 ${scan.image.width} ${scan.image.height}`}
        preserveAspectRatio="none"
      >
        {scan.lines.map((line) =>
          line.poly.length ? (
            <polygon
              key={line.id}
              points={line.poly.map((point) => `${point.x},${point.y}`).join(" ")}
            />
          ) : null,
        )}
      </svg>
    </div>
  );
}

function ActionButton({
  action,
  copied,
  onCopy,
}: {
  action: QuickAction;
  copied: boolean;
  onCopy: (id: string, text: string) => Promise<void>;
}) {
  const Icon = action.icon;
  const content = (
    <>
      <Icon size={18} />
      <span>{copied ? "Copied" : action.label}</span>
    </>
  );

  if (action.href) {
    return (
      <a
        className="action-button"
        href={action.href}
        target="_blank"
        rel="noreferrer"
        title={action.value}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      className="action-button"
      type="button"
      title={action.value}
      onClick={() => void onCopy(action.id, action.value)}
    >
      {content}
    </button>
  );
}

export default App;
