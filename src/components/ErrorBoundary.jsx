import React from "react";
import { reportError } from "../utils/errorReporter";
import { isChunkLoadError, reloadOnceForChunk } from "../utils/chunkReload";
import { IAlert } from "./ui/icons";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // A lazy page whose chunk vanished after a deploy: load the new build once.
    if (isChunkLoadError(error) && reloadOnceForChunk()) return;
    console.error("ErrorBoundary caught:", error, info);
    reportError(error, { source: "ErrorBoundary", componentStack: info?.componentStack });
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = "/home";
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg)",
          fontFamily: "var(--font-body)",
          direction: "rtl",
          padding: 20,
        }}
      >
        <div
          style={{
            maxWidth: 480,
            background: "var(--surface)",
            borderRadius: "var(--radius-lg)",
            padding: 32,
            textAlign: "center",
            boxShadow: "0 10px 40px rgba(0,0,0,0.08)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", marginBottom: 14 }}><IAlert size={44} sw={1.2} /></div>
          <h2 style={{ fontWeight: 900, color: "var(--text)", marginBottom: 10 }}>حدث خطأ غير متوقع</h2>
          <p style={{ color: "var(--text-2)", marginBottom: 20, fontSize: 14 }}>
            نعتذر، حدث خطأ أثناء عرض هذه الصفحة. يمكنك العودة للصفحة الرئيسية.
          </p>
          <button
            onClick={this.handleReload}
            style={{
              background: "var(--ink)",
              color: "var(--on-ink)",
              border: "none",
              borderRadius: "var(--radius)",
              padding: "12px 28px",
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "var(--font-body)",
              fontSize: 14,
            }}
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }
}
