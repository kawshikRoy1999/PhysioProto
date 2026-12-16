// Generates src/app/shared/components/fluent-icons.ts from @fluentui/svg-icons (20px regular + filled).
const fs=require('fs');const dir='node_modules/@fluentui/svg-icons/icons/';
const map={dashboard:'grid',layers:'layer',route:'arrow_routing',users:'people_team',report:'data_bar_vertical',tasks:'task_list_square_ltr',plug:'plug_connected',
'chevron-right':'chevron_right','chevron-left':'chevron_left','chevron-down':'chevron_down','arrow-left':'arrow_left','arrow-right':'arrow_right','arrow-up':'arrow_up','arrow-down':'arrow_down',
x:'dismiss',alert:'warning',critical:'error_circle',info:'info',download:'arrow_download',search:'search',refresh:'arrow_clockwise',plus:'add',check:'checkmark','check-circle':'checkmark_circle',
clock:'clock',sort:'arrow_sort',menu:'navigation',user:'person',calendar:'calendar_ltr',target:'target_arrow',wallet:'wallet',trending:'arrow_trending',
'trending-down':'arrow_trending_down',activity:'pulse',funnel:'data_funnel',gauge:'gauge',building:'building',link:'link',database:'database',flag:'flag',external:'open',filter:'filter',bell:'alert',lock:'lock_closed',
'nav-overview':'board','nav-departments':'building_multiple','nav-journey':'person_heart','nav-staff':'people','nav-reports':'document_data','nav-actions':'clipboard_task_list_ltr','nav-systems':'database_plug_connected',
'panel-left':'panel_left_contract','panel-right':'panel_left_expand',heart:'heart_pulse',money:'money',sync:'arrow_sync_circle',circle:'circle',
'nav-brief':'news','nav-leads':'person_call','nav-appointments':'calendar_person','nav-opportunities':'target_arrow','nav-planning':'data_trending','nav-experiences':'phone_desktop',lens:'lightbulb',calculator:'calculator',copy:'copy',chat:'chat',phone:'phone',send:'send',table:'table',history:'history',scales:'scales',beaker:'beaker'};
const out={};const miss=[];
for(const [k,f] of Object.entries(map)){for(const v of ['regular','filled']){const p=dir+f+'_20_'+v+'.svg';
 if(!fs.existsSync(p)){miss.push(p);continue;} const s=fs.readFileSync(p,'utf8'); out[k+(v==='filled'?':f':'')]=s.replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');}}
if(miss.length){console.error('MISSING',miss.join('\n'));process.exit(1);}
fs.writeFileSync('src/app/shared/components/fluent-icons.ts','// GENERATED from @fluentui/svg-icons (MIT, Microsoft Fluent UI System Icons) by scripts-gen-icons.cjs. Do not edit.\nexport const FLUENT_ICONS: Record<string, string> = '+JSON.stringify(out,null,1)+';\n');
console.log(Object.keys(out).length,'icons');
