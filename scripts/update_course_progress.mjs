// 本程序只扫描文件，不修改任何案例内容。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

function buildProgress(entries,when,sha){
  const ps=entries.map(x=>x.path);
  const paths=new Set(ps);
  const catNames=ps.filter(p=>/^02-信息图形类型案例\/\d\d-[^/]+\/00-标签说明\.md$/.test(p)).map(p=>p.split("/")[1]).sort((a,b)=>a.localeCompare(b,"zh"));
  const docNames=["00-案例概览与原图来源.md","01-基础逻辑分析.md","02-基础数据集.md","03-统计图形分析.md","04-视觉编码分析.md","05-视觉叙事分析.md","08-信息轮盘测定.md"];
  const simplify=s=>s.replace(/^\d\d-/,"");
  const url=p=>"https://github.com/henshley/shu-ju-ke-shi-hua/tree/main/"+p.split("/").map(encodeURIComponent).join("/");
  const clean=s=>String(s).replace(/\|/g,"\\|").replace(/\n/g," ");
  const rows=[],perCase=[],candidateTotal=0;
  for(const cat of catNames){
    const base="02-信息图形类型案例/"+cat,legacy=new Map(),arch=new Map();
    for(const p of ps){
      if(!p.startsWith(base+"/"))continue;
      const tail=p.slice(base.length+1);
      const lm=tail.match(/^案例(\d+)(?:分析|-案例分析)?\.md$/);
      if(lm){legacy.set(+lm[1],p);continue;}
      const cm=tail.match(/^案例\/(CASE-0*(\d+)-[^/]+)\/(.+)$/);
      if(cm){
        const n=+cm[2],item=arch.get(n)||{dir:base+"/案例/"+cm[1],files:[]};
        item.files.push(cm[3]);arch.set(n,item);
      }
    }
    const ids=[...new Set([...legacy.keys(),...arch.keys()])].sort((a,b)=>a-b);
    const need=Math.max(0,2-ids.length);
    const missingLabel=ids.length===0?"案例1、案例2均未开始":ids.length===1?"缺案例2":ids.length===2?"数量已够":`数量已够（多 ${ids.length-2} 个）`;
    rows.push({name:cat,total:ids.length,need,note:missingLabel});
    for(const n of ids){
      const rec=arch.get(n),topImg=ps.some(p=>new RegExp("^"+base+"/案例"+n+"图片\\.(?:png|jpe?g|webp|svg)$","i").test(p));
      const dirImages=rec?rec.files.filter(f=>/\.(png|jpe?g|webp|svg)$/i.test(f)):[];
      const missing=[];
      if(!rec)missing.push("整个 CASE 标准档案（7份 MD＋数据 CSV）");
      else{
        const mdMissing=docNames.filter(x=>!rec.files.includes(x)).map(x=>x.replace(".md",""));
        if(mdMissing.length)missing.push("缺 MD："+mdMissing.join("、"));
        if(!rec.files.includes("02-基础数据集.csv"))missing.push("缺 02-基础数据集.csv");
      }
      if(dirImages.length===0){
        if(topImg)missing.push("原图仍在类型目录，需核对 CASE 内同名原图/引用");
        else missing.push("无本地图：需补作品图片或在 00 说明官方外链");
      }
      if(!legacy.has(n))missing.push("未发现类型目录下的旧版完整分析（如已在 CASE 内分析则忽略）");
      if(missing.length===0)missing.push("文件结构齐全（仍需人工核查内容与评分）");
      perCase.push({type:cat,number:n,name:rec?rec.dir.split("/").pop():`案例${n}`,folder:rec?rec.dir:base,issues:missing,csv:!!rec&&rec.files.includes("02-基础数据集.csv"),img:dirImages.length>0,legacy:legacy.has(n)});
    }
  }
  const catsCount=rows.reduce((n,r)=>n+r.total,0),need02=rows.reduce((n,r)=>n+r.need,0),csvNeed=perCase.filter(x=>!x.csv).length;
  const isoPrefix="03-ISOTYPE基础设计方法/04-案例研究/";
  const isoDrafts=ps.filter(p=>p.startsWith(isoPrefix)&&/^CASE-[^/]+\/README\.md$/.test(p.slice(isoPrefix.length))).map(p=>({path:p,name:p.slice(isoPrefix.length).split("/")[0]})).sort((a,b)=>a.name.localeCompare(b.name));
  const isoGap=Math.max(0,5-isoDrafts.length);
  const isoDetail=isoDrafts.map(x=>{
    const d=isoPrefix+x.name+"/",files=ps.filter(p=>p.startsWith(d)).map(p=>p.slice(d.length));
    const required=["00-案例概览与馆藏来源.md","01-信息转译与基础逻辑分析.md","03-图符词汇与造型语法拆解.md","03-图符语义字典.csv"];
    return {name:x.name,missing:required.filter(f=>!files.includes(f)),note: "已存 README 研究稿，但未按老师独立案例格式建档；定量作品另需 02 统计数据和单位换算及 CSV"};
  });
  const gesNames=["接近律","相似律","良好连续律","共同命运律","共同区域律","连接律","同步律","闭合律","对称律","平行律","图底关系","良好形态原则"];
  const gesPrefix="05-Gestalt视觉组织法则/02-案例库/";
  const gesDirs=[...new Set(ps.filter(p=>p.startsWith(gesPrefix+"CASE-")).map(p=>p.slice(gesPrefix.length).split("/")[0]))];
  const gesCounts=Array.from({length:12},()=>0);
  // 无人工验证的正式分类时，不把未标注主原则的旧图片自动计入已完成。
  for(const d of gesDirs){
    const match=d.match(/(?:^|[-_])G(0[1-9]|1[0-2])(?:[-_]|$)/i);
    const dd=ps.filter(p=>p.startsWith(gesPrefix+d+"/")).map(p=>p.slice((gesPrefix+d+"/").length));
    if(match&&dd.includes("00-案例概览与来源.md")&&dd.includes("01-视知觉分组与错觉同构分析.md"))gesCounts[+match[1]-1]++;
  }
  const need05=gesCounts.reduce((n,v)=>n+Math.max(0,2-v),0);
  const projectPrefix="99-信息图形设计项目/";
  const projectDirs=[...new Set(ps.filter(p=>p.startsWith(projectPrefix)).map(p=>p.slice(projectPrefix.length).split("/")[0]).filter(d=>/^PROJECT-|^学号-/.test(d)))];
  const projectPlan=[
    ["00 项目说明","00-项目说明.md：主题、受众、分类、数据及交付摘要"],
    ["01 选题调研","01-选题调研与轮盘预期.md：受众与 2–3 个参考作品"],
    ["02 数据集","基础数据集.csv＋数据字典与逻辑定稿.md＋原始资料（派生表按需）"],
    ["03 叙事与线框","叙事与编码方案.md＋黑白灰线框图＋人工结构前检表"],
    ["04 设计规范与素材","设计规范与风格母版.md＋风格试片＋数字资产＋数值/结构核对"],
    ["05 初稿与终测","初稿＋12 极人工评分 MD/CSV＋修改对比说明"],
    ["06 最终成品","高清成品图＋可编辑源文件"],
    ["07 AI 提示词日志","按阶段记录初始词、最终词、参数、修改与人工核验"]
  ];
  const lines=[];
  const stamp=when||"未提供",v=sha||"未记录";
  lines.push("# 课程作业进度看板（自动统计）","","**统计来源：** [我的 GitHub `main` 分支](https://github.com/henshley/shu-ju-ke-shi-hua)  · **更新时间：** "+stamp+"  · **基于提交：** `"+v.slice(0,12)+"`",
  "",
  "> **怎么看：**「缺案例」是新增作品的数量；「缺文件」是已经有分析但还没达到老师的档案格式。**仅凭有文件不能证明内容、图片版权或人工轮盘评分已达标。** 每次向 `main` 推送相关文件后由 GitHub Actions 重新生成此页。",
  "",
  "## 一眼看完：还有多少没做？","",
  "| 部分 | 老师要求 | 仓库已有 | 还需新增/完成 |",
  "|---|---:|---:|---:|",
  `| **02 十七种信息图** | 34 例（每类 2） | ${catsCount} 份候选分析（其中超额 ${Math.max(0,catsCount-(34-need02))} 例不能抵扣别类） | **新增 ${need02} 例**，另补现有档案 |`,
  `| **03 ISOTYPE** | 5 例 | ${isoDrafts.length} 份历史研究稿（**未按标准验收**） | **新增 ${isoGap} 例，旧稿 ${isoDrafts.length} 份需规范化** |`,
  `| **05 Gestalt** | 24 例（12 类×2） | ${gesCounts.reduce((a,b)=>a+b,0)} 例有完整可识别主原则档案 | **新增/完成 ${need05} 例** |`,
  `| **99 结课原创信息图** | 1 套完整项目 | ${projectDirs.length} 个正式项目目录 | ${projectDirs.length? "需按下方 00–07 清单逐项检查":"**缺 1 套完整项目**（当前只有通用模板）"} |`,
  "",
  `**案例数量差额：${need02}+${isoGap}+${need05} = ${need02+isoGap+need05} 个待新增案例**，另有 99 的完整项目、现存旧案例补件和人工评价；新案例的总数不等于文件交齐或课程验收通过。`,
  "",
  "## 02｜17 种信息图：每个子文件夹缺多少？","",
  "| 编号/类型 | 已有分析 | 缺新增案例 | 具体待办 |",
  "|---|---:|---:|---|");
  for(const c of rows){lines.push(`| [${clean(c.name)}](${url("02-信息图形类型案例/"+c.name)}) | ${c.total} | **${c.need}** | ${c.note} |`);}
  lines.push("",
  "### 02 已有案例的文件补齐清单","",
  `现存 ${perCase.length} 份候选案例，其中 **${perCase.filter(x=>!x.csv).length} 份没有 CASE 内的基础 CSV**；**${perCase.filter(x=>!x.name.startsWith("CASE-")).length} 份没有标准 CASE 目录**。原图在上层目录不算彻底丢失，但需要检查是否满足老师 V4 的同目录原图/来源声明要求。`,
  "",
  "| 位置 / 案例 | 还需检查或补齐 |",
  "|---|---|");
  for(const c of perCase){lines.push(`| [${clean(c.type)} · 案例${c.number}](${url(c.folder)}) | ${clean(c.issues.join("；"))} |`);}
  lines.push("",
  "**每个 CASE 完整交付的基础清单：** 作品图（或官方外链声明）＋`00` 概览＋`01` 逻辑＋`02` 数据 MD/CSV＋`03` 统计图＋`04` 视觉编码＋`05` 视觉叙事＋`08` 人工轮盘。`06 ISOTYPE` 和 `07 Gestalt` 专项分析只在适用时增加。**即使上述文件都存在，仍需人工确认图面准确、出处、血缘、公式、色值和实际轮盘评分。**",
  "",
  "## 03｜ISOTYPE：五个独立案例还缺什么？","",
  `**现有历史研究稿 ${isoDrafts.length} 份；新案例名额至少还缺 ${isoGap} 个。** 下面四份是研究材料，并非按老师完整案例格式交齐：`,
  "",
  "| 已有研究子文件夹 | 当前还缺的标准文件 |",
  "|---|---|");
  for(const c of isoDetail)lines.push(`| [${clean(c.name)}](${url(isoPrefix+c.name)}) | ${c.missing.map(f=>"`"+f+"`").join("、")}；有真实定量图时还要补统计数据与单位换算 |`);
  lines.push("",
  "**第五个案例：尚未建档。** 只在找到自己要分析的真实作品后按老师格式建 `00` 图源、`01` 转译逻辑、`03` 图符语法和字典 CSV；定量作品再加 `02` 数据与单位文件。不要复制老师案例或编造图像来源。",
  "",
  "## 05｜Gestalt：十二个子类型的空位","",
  "| 编号 | 原则 | 已有可识别正式档案 | 还缺 |","|---|---|---:|---:|");
  for(let i=0;i<12;i++)lines.push(`| G${String(i+1).padStart(2,"0")} | [${gesNames[i]}](${url((ps.find(p=>p.startsWith("05-Gestalt视觉组织法则/01-规则库/G"+String(i+1).padStart(2,"0")+"-")&&p.endsWith(".md"))||"05-Gestalt视觉组织法则/01-规则库"))}) | ${gesCounts[i]} | **${Math.max(0,2-gesCounts[i])}** |`);
  lines.push("",
  "每个新案例：作品原图或合法官方来源＋`00-案例概览与来源.md`＋`01-视知觉分组与错觉同构分析.md`；同一作品已在 02 时只做专项分析并链接，不重复存图。**无主原则标注的案例不会自动认定已归类完成**。",
  "",
  "## 99｜结课大作业：按提交文件逐项核对","",
  projectDirs.length?"**检测到正式项目目录：** "+projectDirs.map(n=>"`"+n+"`").join("、")+"。下列为老师 00–07 的最低交付项，请打开实际项目人工逐项验收。":"**当前只检测到通用的 `00-XXX主题信息图形设计模板`，没有正式 `PROJECT-xxxx-主题/` 项目目录。模板不是成品。**",
  "",
  "| 序号 | 要交的内容 | 当前提示 |","|---|---|---|");
  for(const [k,description] of projectPlan)lines.push(`| ${k} | ${description} | ${projectDirs.length?"请检查正式项目中的对应文件":"**未开始（仅有通用模板）**"} |`);
  lines.push("",
  "## 使用说明","",
  "1. **只要往 `main` 上传/修改真实案例或项目文件，看板就会通过 GitHub Actions 自动重新生成。** 如果 Actions 被禁用或没有写权限，则需要手动运行工作流/脚本，不能声称自动更新成功。",
  "2. **计数规则**：02 以每个类型内的顶层`案例N分析.md`或 CASE 档案去重；同类型第三例显示为超额，不抵扣其他类型；03 README 只算历史草稿；05 只计有明确 G 编号且两份标准分析 MD 的案例；99 模板不算正式项目。",
  "3. **这不是虚构的教师验收结论**：它检查 GitHub 目录和文件存在性；版权、数据是否真实、分析质量、人工12极打分必须自己复核。",
  "4. [查看机器可读 JSON](./02-课程作业进度数据.json)；自动统计程序位于 [`scripts/update_course_progress.mjs`](../../scripts/update_course_progress.mjs)。",
  "");
  return {markdown:lines.join("\n"),json:JSON.stringify({updated_at:when,head_sha:sha,summary:{required_new_cases:need02+isoGap+need05,infographic:{target:34,candidates:catsCount,missing_by_type:need02,csv_missing:csvNeed},isotype:{target:5,legacy_drafts:isoDrafts.length,additional_cases_needed:isoGap},gestalt:{target:24,formal_recognized:gesCounts.reduce((a,b)=>a+b,0),needed:need05},final_project:{target:1,project_directories:projectDirs.length}},infographic_types:rows,infographic_cases:perCase,isotype_drafts:isoDetail,gestalt:gesNames.map((name,i)=>({id:"G"+String(i+1).padStart(2,"0"),name,complete:gesCounts[i],missing:Math.max(0,2-gesCounts[i])})),project_requirements:projectPlan},null,2)+"\n"};
}

const root=process.cwd();
const files=[];
function walk(d="") {
  for(const e of fs.readdirSync(path.join(root,d),{withFileTypes:true})) {
    if([".git","node_modules",".next"].includes(e.name)) continue;
    const rel=d?d+"/"+e.name:e.name;
    if(e.isDirectory()) walk(rel);
    else if(e.isFile()) files.push({path:rel,size:fs.statSync(path.join(root,rel)).size});
  }
}
walk();
let head=process.env.GITHUB_SHA||"";
if(!head){try{head=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();}catch{head="local";}}
const result=buildProgress(files,new Date().toISOString().replace("T"," ").replace(/\.\d+Z$/," UTC"),head);
const dir=path.join(root,"99-信息图形设计项目");
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,"02-课程作业进度看板.md"),result.markdown,"utf8");
fs.writeFileSync(path.join(dir,"02-课程作业进度数据.json"),result.json,"utf8");
console.log("作业进度已生成。");
