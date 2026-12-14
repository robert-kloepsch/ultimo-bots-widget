// The widget and hosted chat read the same 0–50 corner setting. Keep the
// normalized factor live so the portal preview can change it without a remount.
export function chatCornerFactor(value) {
  const radius = Number(value ?? 50);
  return Number.isFinite(radius) ? Math.min(50, Math.max(0, radius)) / 50 : 1;
}

export const chatHistoryStyle = `
.saicf-chat-window,.chat-window{
  --saicf-window-radius:calc(16px * var(--saicf-rk,1));
  --saicf-button-radius:calc(10px * var(--saicf-rk,1));
  --saicf-item-radius:calc(8px * var(--saicf-rk,1));
}
.saicf-h-root[hidden],.saicf-h-root [hidden],.saicf-h-back[hidden],.saicf-h-write[hidden],.saicf-h-clear[hidden]{display:none!important}
.saicf-choosing-chat > :not(.saicf-h-root){visibility:hidden!important;pointer-events:none!important}
.saicf-h-root{position:absolute;inset:0;z-index:2147483647;background:white;color:#1c1d21;font-size:14px;line-height:1.45;letter-spacing:-.01em;isolation:isolate;container-type:inline-size}
.saicf-h-root.saicf-h-overlay{background:transparent}
.saicf-h-root *{box-sizing:border-box}
.saicf-h-root button,.saicf-h-nav{appearance:none;display:flex;align-items:center;justify-content:center;gap:9px;background:none;padding:0;border:0;margin:0;cursor:pointer;color:inherit;font:inherit;letter-spacing:inherit;touch-action:manipulation}
/* A 44px-tall target sits on the same 30px line as the title and logo. */
.saicf-header-actions,.chat-header-actions{display:flex;align-items:center;position:relative;flex:none;margin-inline-end:-4px}
.saicf-h-nav,.saicf-h-head .saicf-h-nav{width:44px;height:44px;flex:none;position:relative;margin-block:-7px;border-radius:var(--saicf-window-radius)}
/* The back target already provides the space before the logo or title. Cancel the 8px flex gap here only. */
.saicf-h-back{margin-inline:-7px -8px}
/* Keep 5px between highlights and the last icon centered 25px from the edge on every screen. */
:is(.saicf-header-actions,.chat-header-actions)>.saicf-h-nav{width:38px}
.saicf-header-actions .saicf-menu,.chat-header-actions .chat-menu{right:4px}
.saicf-h-nav:disabled,.saicf-h-clear:disabled{opacity:.5;cursor:default}
/* Keep the 33px highlight and its scaled corners independent of hit width. */
.saicf-h-nav,.saicf-h-more{position:relative;isolation:isolate}
.saicf-h-nav::before,.saicf-h-more::before{
  content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;z-index:-1;pointer-events:none;
  border-radius:inherit;transform:translate(-50%,-50%) scale(.75);
}
@media(hover:hover) and (pointer:fine){
  /* Leave 3px clear on either side of the 1px divider. Keep the full row clickable. */
  .saicf-h-row:hover::after{
    content:"";position:absolute;inset:4px 0 3px;z-index:-1;pointer-events:none;
    background:#f7f8fa;border-radius:inherit;
  }
}
.saicf-h-nav:enabled:is(:hover,:focus-visible,[aria-expanded=true])::before{
  background:#ffffff25;
  background:color-mix(in srgb,currentColor 15%,transparent);
}
.saicf-h-root svg,.saicf-h-nav svg{display:block;width:20px;height:20px;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.9;fill:none;flex:none}
.saicf-h-nav[aria-haspopup=menu] svg,.saicf-h-root .saicf-h-more svg{stroke-width:3.4}
.saicf-h-back.saicf-h-dot:after{content:"";width:8px;height:8px;border:1px solid white;position:absolute;top:6px;right:5px;border-radius:50%;background:#07865f}
.saicf-logo-message-container,.chat-header-left{min-width:0}
.saicf-chat-title,.chat-header-title{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
/* Align rows to the painted left edge of the 16px glyph in the header's first column. */
.saicf-h-screen{--saicf-h-side:44px;--saicf-h-indent:calc((var(--saicf-h-side) - 16px) / 2);height:100%;display:flex;flex-direction:column}
.saicf-h-head,.saicf-h-list{padding-inline:3px}
.saicf-h-head{display:grid;grid-template-columns:var(--saicf-h-side) minmax(0,1fr) auto;align-items:center;min-height:50px;padding-block:10px;flex:none}
.saicf-h-head>svg{justify-self:center}
.chat-window .saicf-h-head{min-height:54px}
@media(max-width:768px){.saicf-h-head{min-height:54px}}
.saicf-h-title{font-size:17px;font-weight:600;letter-spacing:-.02em}
/* A native scrollbar gutter would move long lists out of line with the header. */
.saicf-h-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-block:6px;scrollbar-width:none}
.saicf-h-list::-webkit-scrollbar{display:none}
.saicf-h-row{display:flex;align-items:center;position:relative;isolation:isolate;border-radius:var(--saicf-window-radius)}
.saicf-h-row+.saicf-h-row:before{content:"";position:absolute;inset:0 10px auto var(--saicf-h-indent);height:1px;background:#e9eaee;pointer-events:none}
.saicf-h-menu button:hover{background:#f7f8fa}
.saicf-h-root .saicf-h-open{flex:1;min-width:0;min-height:60px;text-align:left;justify-content:flex-start;gap:11px;padding:8px 12px 8px var(--saicf-h-indent);border-radius:inherit}
.saicf-h-words{min-width:0;flex:1;display:grid;gap:1px;overflow-wrap:anywhere}
.saicf-h-topic{font-weight:600;font-size:15px;letter-spacing:-.018em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.saicf-h-meta,.saicf-h-date{font-size:12px;color:#656a76}
.saicf-h-date{white-space:nowrap}
.saicf-h-fresh .saicf-h-meta{color:#007556;display:flex;align-items:center;gap:6px;font-weight:500}
.saicf-h-fresh .saicf-h-meta:before{content:"";background:currentColor;width:7px;height:7px;border-radius:50%;flex:none}
.saicf-h-root .saicf-h-more{width:var(--saicf-h-side);height:44px;flex:none;border-radius:var(--saicf-button-radius);color:#666b76}
.saicf-h-more:is(:hover,:focus-visible,[aria-expanded=true])::before{background:#e9ecf1}
.saicf-h-menu{position:absolute;right:15px;z-index:2;background:#fff;padding:6px;border-radius:var(--saicf-button-radius);box-shadow:0 3px 8px #11142512,0 10px 24px #1114251e;border:1px solid #e9eaee;max-width:calc(100% - 30px)}
.saicf-h-menu button{justify-content:flex-start;padding:0 12px;min-height:44px;width:100%;border-radius:var(--saicf-item-radius)}
.saicf-h-root .saicf-h-forget,.saicf-h-status{color:#b1233a}
.saicf-h-foot{flex:none;display:grid;gap:12px;padding:14px 20px max(17px,env(safe-area-inset-bottom));text-align:center}
.saicf-h-status:empty{display:none}
.saicf-h-foot .saicf-h-create{font-size:15px;font-weight:600;min-height:48px;border-radius:var(--saicf-button-radius)}
.saicf-h-create:hover{filter:brightness(.94)}
.saicf-h-hint{display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:#656a76}
.saicf-h-hint svg{width:14px;height:14px}
.saicf-h-foot :is(.saicf-powered-by,.chat-powered-by){overflow-wrap:anywhere}
.saicf-h-mask{position:absolute;inset:0;display:grid;align-items:end;background:#0c102752;z-index:4;overflow:auto}
.saicf-h-sheet{display:grid;gap:10px;padding:23px 22px max(23px,env(safe-area-inset-bottom));background:white;border-radius:var(--saicf-window-radius) var(--saicf-window-radius) 0 0;overflow-wrap:anywhere}
.saicf-h-question{font-size:18px;font-weight:600}
.saicf-h-subject{font-weight:500}
.saicf-h-subject:empty{display:none}
.saicf-h-detail,.saicf-h-empty{color:#646975}
.saicf-h-empty{text-align:center;padding:2em}
.saicf-h-actions{display:flex;gap:10px;margin-top:10px}
.saicf-h-actions button{min-height:44px;flex:1;background:#f3f4f6;border-radius:var(--saicf-button-radius);font-weight:500}
.saicf-h-actions .saicf-h-remove{background:#b62938;color:white}
.saicf-h-screen[aria-busy=true] .saicf-h-list,.saicf-h-screen[aria-busy=true] .saicf-h-create{opacity:.6;pointer-events:none}
@container(max-width:360px){
 .saicf-h-root .saicf-h-open{gap:8px;padding-right:8px}
 .saicf-h-foot{padding-inline:14px}
}
`;
