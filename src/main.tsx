import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./styles.css";
import { QuizRepository } from "./lib/storage";

function Bootstrap() {
  const [repository, setRepository] = useState<QuizRepository>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let opened: QuizRepository | undefined;
    QuizRepository.open()
      .then((value) => {
        opened = value;
        if (active) setRepository(value);
      })
      .catch(() => {
        if (active) setError("无法打开本机学习记录。请确认浏览器允许本站保存数据后重试。");
      });
    return () => {
      active = false;
      void opened?.close();
    };
  }, []);

  if (error) {
    return (
      <div className="loading-screen">
        <span className="brand-mark">继</span>
        <h1>暂时无法启动</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!repository) {
    return (
      <div className="loading-screen">
        <span className="brand-mark">继</span>
        <p>正在准备题库与学习记录…</p>
      </div>
    );
  }
  return <App repository={repository} />;
}

createRoot(document.getElementById("root")!).render(<Bootstrap />);
