import { ImageResponse } from "workers-og";

export interface ShareImageParams {
  nickname?: string;
  score: number;
  total: number;
  outperformPercent: number;
}

export function renderShareImage(params: ShareImageParams): Response {
  const { nickname, score, total, outperformPercent } = params;
  const heading = nickname
    ? `${nickname} scored ${score}/${total}`
    : `Scored ${score}/${total}`;
  const outperformLine =
    outperformPercent >= 0
      ? `Frontier models out-performed them by ${outperformPercent.toFixed(1)} points on this quiz`
      : `They out-performed frontier models by ${Math.abs(outperformPercent).toFixed(1)} points on this quiz`;

  const html = `
    <div style="display:flex;flex-direction:column;justify-content:center;align-items:center;height:100%;width:100%;background:#0f172a;color:white;font-family:sans-serif;padding:60px;">
      <div style="display:flex;font-size:28px;letter-spacing:2px;text-transform:uppercase;color:#94a3b8;">Humans vs LLMs</div>
      <div style="display:flex;font-size:64px;font-weight:700;margin-top:20px;">${heading}</div>
      <div style="display:flex;font-size:32px;margin-top:30px;color:#38bdf8;">${outperformLine}</div>
      <div style="display:flex;font-size:24px;margin-top:40px;color:#94a3b8;">Can you beat LLMs on Humanity's Last Exam?</div>
    </div>
  `;

  return new ImageResponse(html, { width: 1200, height: 630 }) as unknown as Response;
}
