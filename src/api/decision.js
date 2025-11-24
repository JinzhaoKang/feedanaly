import axios from "axios";

/** POST /api/v1/decision/run （会被 vue.config.js 代理到 http://localhost:8000） */
export function runHybridDecision(form) {
  return axios.post("/api/v1/decision/run", form, {
    onUploadProgress: (e) => {
      // 可选：显示上传进度
      // console.log("upload", Math.round((e.loaded / (e.total || 1)) * 100) + "%");
    },
  });
}

