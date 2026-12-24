export const cardCSS = `
.wb.wf-shell .wf-canvas .wf-node[data-kind] {
  width:310px; padding:8px; gap:6px; border-radius:16px;
  border:1px solid color-mix(in srgb,var(--ink) 14%,var(--paper));
  background:var(--paper); box-shadow:0 3px 10px #0000000d;
}
.wb.wf-shell .wf-canvas .wf-node[data-kind=start]{height:124px}
.wb.wf-shell .wf-canvas .wf-node[data-kind=start]:has(.hc-config,.hc-result){height:236px}
.wb.wf-shell .wf-canvas .wf-node[data-kind]:is(.sel,:focus-within){
  border-color:color-mix(in srgb,var(--ink) 58%,var(--paper));box-shadow:0 0 0 1px var(--hair)
}
.wb.wf-shell .wf-canvas .wf-node[data-kind]:is([data-state=waiting],[data-state=running]){border-color:var(--status)}
.wb.wf-shell .wf-node .hc-head{height:21px;gap:5px;padding-left:4px;font-size:11px;color:var(--dim)}
.wb.wf-shell .hc-head .wf-icon{background:none;width:15px;height:16px;color:inherit}
.wb.wf-shell .hc-head .wf-icon svg{width:14px;height:14px}
.wb.wf-shell .hc-head .wf-title{font-size:12px;font-weight:550;letter-spacing:0;color:var(--ink)}
.wb .hc-kind:after{content:'·';margin-left:5px}
.wb .hc-state{color:var(--status,var(--dim));text-transform:capitalize}
.wb.wf-shell .hc-head button,.wb.wf-shell .hc-body button{
  border:none;box-shadow:none;background:transparent;padding:3px 5px;min-width:22px;height:23px;
  color:inherit;font-size:12px;gap:4px;border-radius:6px
}
.wb.wf-shell .wf-node :is(.hc-head,.hc-body) button:hover:not(:disabled){background:var(--shade)}
.wb .hc-body,.wb .hc-config{display:flex;flex-direction:column;gap:6px;min-height:0;cursor:default}
.wb .hc-body,.wb .hc-body .hc-fill{flex:1;min-height:0}
.wb .hc-body .hc-row{display:flex;align-items:center;gap:5px;min-width:0}
.wb .hc-config .hc-row>*{flex:1;min-width:0}
.wb.wf-shell .hc-body :is(input,select,textarea){
  color:var(--ink);background:var(--plate);padding:6px 9px;border:none;box-shadow:none;
  border-radius:9px;resize:none;font-size:13px;line-height:1.36;min-height:0;touch-action:auto;
  user-select:text;scrollbar-width:thin;outline-offset:-1px
}
.wb.wf-shell .hc-body :is(input,select){height:33px;flex-shrink:0;text-overflow:ellipsis}
.wb.wf-shell .hc-body textarea{padding:10px;font-size:14px}
.wb.wf-shell .hc-body :is(input,textarea)::placeholder{color:var(--dim)}
.wb.wf-shell .hc-body :is(select,input,textarea):disabled{opacity:1;-webkit-text-fill-color:currentColor}
.wb.wf-shell .hc-body button.hc-toggle{background:var(--plate);height:28px;margin-top:auto}
.wb.wf-shell .wf-node .hc-body button.hc-run{background:var(--ink);color:var(--ground);height:33px;
  flex:none;width:100%;font-size:13px;font-weight:600;border-radius:8px;gap:6px}
.wb.wf-shell .wf-node .hc-body button.hc-run:hover:not(:disabled){background:color-mix(in srgb,var(--ink) 90%,var(--ground))}
.wb .hc-run svg{fill:none}
.wb .hc-inline-time,.wb .hc-next-time{display:flex;align-items:center;gap:4px;min-width:0}
.wb .hc-next-time{justify-content:space-between;color:var(--dim);line-height:16px}
.wb .hc-next-time small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}
.wb.wf-shell .hc-body .hc-next-time button{font-size:11px;flex:none;height:17px;padding:0 2px;color:var(--ink);text-decoration:underline;text-underline-offset:2px}
.wb.wf-shell .hc-body .hc-inline-time button.hc-chip{height:30px;padding:4px 7px;border-radius:8px;background:var(--plate);display:block;flex:1 1 auto;min-width:0;font-size:12px;font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.wb.wf-shell .hc-body .hc-inline-time button.hc-chip:is(:hover,[aria-expanded=true]):not(:disabled){background:var(--shade);box-shadow:inset 0 0 0 1px var(--hair)}
.wb.wf-shell .hc-body .hc-quick-pop{position:fixed;inset:auto;margin:0;border:1px solid var(--hair);color:var(--ink);background:var(--paper);border-radius:14px;padding:10px;max-width:calc(100vw - 12px);max-height:calc(100vh - 12px);box-shadow:0 8px 32px #0002;overflow:auto;box-sizing:border-box;cursor:default;overscroll-behavior:contain}
.wb.wf-shell .hc-body .hc-quick-pop:popover-open{display:flex;flex-direction:column;gap:10px}
.wb .hc-quick-pop :is(.hc-dow,.hc-picks,.hc-clock-row){display:flex;gap:4px;align-items:center}
.wb.wf-shell .hc-body .hc-quick-pop button{height:32px;flex:1;min-width:34px;white-space:nowrap;border-radius:7px;padding:4px 6px;font-size:12px}
.wb.wf-shell .hc-body .hc-quick-pop button[aria-pressed=true],.wb.wf-shell .wf-node .hc-body .hc-quick-pop button[aria-pressed=true]:hover{background:var(--ink);color:var(--paper);opacity:1}
.wb .hc-kind-list{display:grid;min-width:140px;gap:2px}
.wb.wf-shell .hc-body .hc-kind-list button{justify-content:flex-start;text-align:left;padding:4px 10px;font-size:13px}
.wb.wf-shell .hc-body .hc-quick-pop label{display:grid;gap:5px;color:var(--dim);font-size:12px;margin:0}
.wb.wf-shell .hc-body .hc-quick-pop :is(input,select){width:100%;min-width:110px;font-size:13px;font-variant-numeric:tabular-nums}
.wb.wf-shell .hc-body .hc-quick-pop .hc-repeat{display:flex;justify-content:space-between;align-items:center;gap:10px}
.wb.wf-shell .hc-body .hc-repeat select{width:auto;flex:1}
.wb.wf-shell .hc-body .hc-quick-pop small{font-size:12px;color:var(--dim)}


.wb.wf-shell .wf-canvas .wf-node[data-kind=agent]{height:370px}
.wb .hc-body .hc-task,.wb .hc-result{display:flex;flex-direction:column;background:var(--plate);border-radius:9px;min-width:0}
.wb.wf-shell .hc-task textarea{background:none;padding-bottom:5px}
.wb .hc-body .hc-picker{padding:2px 7px;gap:3px}
.wb.wf-shell .hc-picker>button{padding:1px;height:25px;gap:3px;color:var(--dim)}
.wb.wf-shell .hc-picker>select{flex:1;height:26px;background:none;padding:1px 2px;font-size:12px}
.wb .hc-picker>small{max-width:43%;font-size:11px}
.wb .hc-avatar{flex:none;display:grid;place-items:center;border-radius:7px;width:21px;height:21px;overflow:hidden;
  color:var(--tag);background:color-mix(in srgb,var(--tone) 15%,var(--paper));font-size:10px;font-weight:620}
.wb .hc-avatar>img{width:100%;height:100%;object-fit:cover;display:block}
.wb .hc-avatar:has(img,span){background:transparent}
.wb .hc-head .hc-avatar{border-radius:6px}
.wb .wf-detail .hc-avatar{display:inline-grid;vertical-align:middle;margin-right:3px}
.wb .hc-avatar>span{flex:none;display:inline-flex}
.wb .hc-fields{padding:0 6px 4px;justify-content:space-between;color:var(--dim)}
.wb .hc-fields button{max-width:80%}
.wb .hc-fields button span{font:12px ui-monospace,monospace}
.wb.wf-shell .hc-body .hc-fields small{font-size:11px}
.wb .hc-pop{position:fixed;inset:auto;margin:0;width:min(300px,calc(100vw - 16px));max-height:calc(100vh - 16px);
  border:1px solid var(--line);border-radius:15px;background:var(--paper);color:var(--ink);padding:6px;
  box-shadow:0 10px 30px #0003;pointer-events:auto}
.wb .hc-pop>.hc-row{border-bottom:1px solid var(--line);color:var(--dim);padding-left:8px;margin-bottom:4px}
.wb.wf-shell .hc-pop input{background:transparent;font-size:14px;flex:1}
.wb .hc-options{overflow:auto;max-height:min(330px,calc(100vh - 86px));overscroll-behavior:contain}
.wb .hc-options p{padding:10px}
.wb.wf-shell .hc-options button{width:100%;text-align:left;padding:8px;height:auto;gap:10px;font-size:14px}
.wb .hc-options button>span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.wb .hc-options small{display:block;font-weight:400}
.wb .hc-options .hc-avatar{width:31px;height:31px;border-radius:10px;font-size:12px}
.wb .hc-result{flex:1;min-height:0;padding:4px 9px 7px;overflow:hidden}
.wb [data-kind=agent] .hc-result{flex:0 0 115px}
.wb .hc-result>.hc-row{gap:2px;height:23px;flex:none;color:var(--dim)}
.wb.wf-shell .hc-result>.hc-row button{font-size:17px;line-height:1}
.wb.wf-shell .hc-result>.hc-row button span{font-size:11px}
.wb.wf-shell .hc-result .wb-result{display:flex;align-items:start;justify-content:start;text-align:left;flex:1;width:100%;height:auto;min-height:0;
  overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;scrollbar-width:thin;user-select:text;
  font-weight:400;font-size:13px;line-height:1.4;padding:0 1px;touch-action:auto}
.wb .hc-result[data-delivered=true]{background:color-mix(in srgb,var(--ok) 10%,var(--paper));color:var(--ok)}
.wb .hc-result[data-error=true]{color:var(--bad)}

.wb.wf-shell .wf-canvas .wf-node[data-kind=approval]{height:265px}
.wb.wf-shell .hc-body .hc-question,.wb .hc-review{background:var(--plate);border-radius:9px;padding:9px 12px}
.wb .hc-body .hc-question{height:71px;font-size:14px}
.wb .hc-review{display:flex;flex-direction:column;gap:4px}
.wb .hc-body div.wb-result{overflow:auto;scrollbar-width:thin;overflow-wrap:anywhere;white-space:pre-wrap;user-select:text}
.wb .hc-path{padding:6px}
.wb.wf-shell .hc-body .hc-vote button{flex:1;background:var(--plate);height:33px;font-size:13px;font-weight:600}
.wb.wf-shell .hc-body .hc-vote button:first-child{color:var(--bad)}
.wb.wf-shell .hc-body .hc-vote button:last-child{background:var(--ink);color:var(--ground)}
.wb.wf-shell .hc-body .hc-vote button:last-child:hover{background:color-mix(in srgb,var(--ink) 90%,var(--ground))}

.wb.wf-shell .wf-canvas .wf-node[data-kind=condition]{height:304px}
.wb .hc-judge{background:var(--plate);border-radius:9px;padding:2px 3px}
.wb.wf-shell .hc-judge>select{font-size:12px;height:27px;padding-block:3px;border-top:1px solid var(--hair);border-radius:0}
.wb .hc-rule{padding:10px}
.wb.wf-shell .hc-body .hc-branch{height:23px;justify-content:start;padding-inline:8px}

.wb.wf-shell .wf-canvas .wf-node[data-kind=output]{height:295px}
.wb .hc-body .hc-target>*{flex:1}
.wb.wf-shell .hc-body .hc-target select:not(:disabled):has(option:checked:disabled){color:var(--bad)}
.wb.wf-shell [data-kind=output] .hc-body textarea{padding:7px 9px;font-size:13px}
.wb [data-kind=output] .hc-result{flex:0 0 61px}
.wb .wf-node .hc-actions{display:flex;position:absolute;bottom:calc(100% + 10px);right:0;gap:3px;padding:3px;background:var(--paper);border:1px solid var(--hair);border-radius:11px;box-shadow:0 2px 10px #0001;white-space:nowrap}
.wb.wf-shell .hc-actions button{padding:3px 9px;border-radius:8px;font-size:12px;box-shadow:none;border:none;height:27px;background:var(--plate);color:var(--ink)}
.wb.wf-shell .hc-actions button:hover{background:var(--hair)}

.wb.wf-shell .wf-canvas .wf-node[aria-current=step]{--wf-active:light-dark(#1264d9,#61ceff);border-color:var(--wf-active);box-shadow:0 0 0 5px color-mix(in srgb,var(--wf-active) 12%,transparent),0 5px 23px color-mix(in srgb,var(--wf-active) 16%,transparent)}
.wb.wf-shell .wf-node[aria-current=step] .hc-state{font-weight:650;color:var(--wf-active)}
.wb.wf-shell .wf-node[aria-current=step] .wf-icon{animation:none}
.wb.wf-shell .wf-node>svg.wf-running-orbit{position:absolute;left:-9px;top:-9px;overflow:visible;pointer-events:none;z-index:1;color:var(--wf-active);width:calc(100% + 18px);height:calc(100% + 18px)}
@keyframes wf-running-lap {to{stroke-dashoffset:calc(var(--wf-phase,0px) - 100px)}}
.wb .wf-orbit-trail rect:nth-child(2){--wf-phase:-10px}
.wb .wf-orbit-trail rect:nth-child(3){--wf-phase:-18px}
.wb .wf-orbit-trail rect.wf-orbit-head{--wf-phase:-25px}
@media(prefers-reduced-motion:no-preference){.wb .wf-orbit-trail rect{animation:wf-running-lap 2.2s linear infinite}}
@media(prefers-reduced-motion:reduce){.wb .wf-orbit-trail{display:none}.wb .wf-running-orbit>rect{opacity:1;stroke-width:4}}
`;
