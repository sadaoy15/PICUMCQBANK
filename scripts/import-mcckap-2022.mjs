// Source-faithful import: no answers or clinical rationales are inferred.
// Input: 2.5x JPEG page renders, Tesseract TSV JSON, and 4x PNG figure pages in tmp/pdfs/mcckap-2022.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const ROOT = process.cwd();
const TMP = path.join(ROOT, 'tmp/pdfs/mcckap-2022');
const ASSETS = path.join(ROOT, 'public/images/mcckap-2022');
const SOURCE = 'Pediatric Multidisciplinary Critical Care Knowledge Assessment Program 2022';
const clean = s => s.replace(/\bH[,;]0\b/g,'H2O').replace(/\bFIO[,;]\b/g,'FIO2').replace(/\bFI0[,;]/g,'FIO2').replace(/\bFIO[,;]/g,'FIO2').replace(/\bSpO[,;]/g,'SpO2').replace(/\bmm\?/g,'mm^3').replace(/\bmL\/m\?/g,'mL/m^2').replace(/\b([A-Z])(?=\d+-year)/g,'$1 ').replace(/^AA (?=\d)/,'A ').replace(/\bAd-year-old/g,'A 4-year-old').replace(/A12:year-old gir\b/g,'A 12-year-old girl').replace(/\bLivertransaminase/g,'Liver transaminase').replace(/\bArterialblood/g,'Arterial blood').replace(/\bfollowing ii the/g,'following is the').replace(/\bleft eg\b/g,'left leg').replace(/\s+/g, ' ').trim();
// Corrections confirmed against the source image or unambiguous OCR formatting.
const reviewedWords = {
  Whatis: 'What is', Plasmafree: 'Plasma free', Waitforan: 'Wait for an',
  Aneonate: 'A neonate', Addadditional: 'Add additional', thonchi: 'rhonchi',
  ltreduces: 'It reduces', ltdecreases: 'It decreases', Itis: 'It is',
  iritability: 'irritability', levetriacetam: 'levetiracetam', Platelettransfusion: 'Platelet transfusion',
  Itincreases: 'It increases', ltincreases: 'It increases', Normalsaline: 'Normal saline',
  iIncreaseininsulin: 'Increase in insulin', Calciumchloride: 'Calcium chloride', Arhythmia: 'Arrhythmia',
  Itisdenser: 'It is denser', Ithasdirect: 'It has direct', Ithas: 'It has',
  ObtainaheadCTscan: 'Obtain a head CT scan', Checkbladder: 'Check bladder',
  Afull: 'A full', Propranalol: 'Propranolol', AtoC: 'A to C', CtoD: 'C to D',
  BtoD: 'B to D', AtoE: 'A to E', Serotoninsyndrome: 'Serotonin syndrome',
  Thyroidstorm: 'Thyroid storm', Metbolicacidosis: 'Metabolic acidosis',
  Highoxyhemoglobin: 'High oxyhemoglobin', ATIll: 'ATIII', Pumonaryedema: 'Pulmonary edema',
  Sicklecelldisease: 'Sickle cell disease', bowelirrigation: 'bowel irrigation',
  Aresearcher: 'A researcher', Poorfeeding: 'Poor feeding', Aclinician: 'A clinician',
  Changethefrequencyto6: 'Change the frequency to 6', forimmediate: 'for immediate',
  subacuteheadaches: 'Subacute headaches', Afemale: 'A female', Apreviously: 'A previously',
  Typelalveolar: 'Type I alveolar', Pumonaryareriovenous: 'Pulmonary arteriovenous',
  Startinsulin: 'Start insulin', IVimmunoglobulin: 'IV immunoglobulin', Nitricoxide: 'Nitric oxide',
  Achild: 'A child', Startanorepinephrine: 'Start a norepinephrine',
  Makenochangeinintervention: 'Make no change in intervention', GFRandvolume: 'GFR and volume',
  sheis: 'she is', Increasemilrinone: 'Increase milrinone', Administerablood: 'Administer a blood',
  Achest: 'A chest', Cardiacallograftvasculopathy: 'Cardiac allograft vasculopathy',
  girlis: 'girl is', aventricular: 'a ventricular', tycrocortisone: 'Hydrocortisone',
  ifthe: 'if the', continuouslyat: 'continuously at', witharatio: 'with a ratio',
  Aresident: 'A resident', Bloodtests: 'Blood tests', Acritically: 'A critically',
  mtemittenthemodialysis: 'Intermittent hemodialysis', accidently: 'accidentally',
};

const reviewedWordPattern = new RegExp(`\\b(?:${Object.keys(reviewedWords).join('|')})\\b`, 'g');
function reviewScanText(value) {
 return value
  .replace(reviewedWordPattern, word => reviewedWords[word])
  .replace(/^AS5?(?=-year-old)/, 'A 5')
  .replace(/^AT7?(?=-year-old)/, 'A 7')
  .replace(/^Al4[.-]year-old/, 'A 14-year-old')
  .replace(/^Ad4-year-old/, 'A 4-year-old')
  .replace(/^Al(?=-(?:year|week)-old)/, 'A 1')
  .replace(/^AA(?=\d)/, 'A ')
  .replace(/^A(?=\d)/, 'A ')
  .replace(/\b(\d+)year-old\b/g, '$1-year-old')
  .replace(/\b(\d+)-year old\b/g, '$1-year-old')
  .replace(/\b(month-old)-boy\b/g, '$1 boy')
  .replace(/\b(mm) He\b/g, '$1 Hg')
  .replace(/\bPa[Cc][O0o](?:[j;y]|,,?)(?=\s|,|\d|$)/g, 'PaCO₂')
  .replace(/\bPa[O0](?:[j;]|,,?)(?=\s|,|\d|$)/g, 'PaO₂')
  .replace(/\bPaCO2\b/g, 'PaCO₂')
  .replace(/\bPaO2\b/g, 'PaO₂')
  .replace(/\bPCO(?:[j;]|,,?)(?=\s|,|$)/g, 'PCO₂')
  .replace(/\bPO(?:[j;]|,,?)(?=\s|,|$)/g, 'PO₂')
  .replace(/\bCO(?:[;]|,,?)(?=\s|,|$)/g, 'CO₂')
  .replace(/\b(PaCO₂|PaO₂|PCO₂|PO₂|CO₂),(?=\d)/g, '$1, ')
  .replace(/\bFIO2\b/g, 'FiO₂')
  .replace(/\bH[2₂]O\b/g, 'H₂O')
  .replace(/\bSpO2\b/g, 'SpO₂')
  .replace(/\bu[gL](?=\/|\b)/g, unit => 'µ' + unit[1])
  .replace(/(\d)(mm Hg|mmol\b)/g, '$1 $2')
  .replace(/\b20%lipid\b/g, '20% lipid')
  .replace(/\bmL\s+\/kg\b/g, 'mL/kg')
  .replace(/(\d)[- ](?:1b|Ib)\./g, '$1 lb.')
  .replace(/\bfactor Vil\b/g, 'factor VII')
  .replace(/\b(positive end|clot)-\s+(?=expiratory|bound)/g, '$1-');
}

// Page-image review for changes that depend on the individual case or choice.
const reviewedItems = new Map([
 [2,{stem:[['hematopoetic','hematopoietic']]}],
 [5,{stem:[['PAO;','PAO₂'],['Pac,','PaCO₂,'],['0.87','0.8?']]}],
 [10,{stem:[['(INO)','(iNO)'],['Pads,','PaO₂,']]}],
 [11,{stem:[['why helio is most likely improve','why heliox is most likely to improve']]}],
 [23,{stem:[['Physical examination i significant for light','Physical examination is significant for slight']],choices:{A:'Levetiracetam'}}],
 [25,{stem:[['an $3 gallop','an S3 gallop'],['b-type natriuretic peptide','B-type natriuretic peptide']]}],
 [27,{stem:[['Ala-year-old','A 14-year-old'],['a iver biopsy','a liver biopsy'],['results are sill pending','results are still pending'],['WBC, count','WBC count']]}],
 [30,{choices:{D:'Day-of-procedure screening is not required if a screening was performed 48 hours before sedation.'}}],
 [32,{stem:[['37,000/ WL','37,000/µL']]}],
 [35,{stem:[['83/46 mm Hg, She','83/46 mm Hg. She'],['0.05 g/kg/min','0.05 µg/kg/min'],['0.25 pg/kg/min','0.25 µg/kg/min']]}],
 [36,{stem:[['155 mm Hg, Which','155 mm Hg. Which']]}],
 [37,{choices:{A:'Increased chronotropic effects of β1 agonism'},note:'The scan lists the temperature as 38 °C (104 °F). The two readings do not agree, so both are retained as printed.'}],
 [50,{stem:[['boy presents with','boy with']]}],
 [52,{note:'The scan gives the hemoglobin unit as mg/dL. The value and unit are retained as printed.'}],
 [54,{stem:[['190/120 mm Hg, Her','190/120 mm Hg. Her'],['history i significant','history is significant']]}],
 [57,{stem:[['respiratory failure, Which','respiratory failure. Which']]}],
 [60,{stem:[['immunodeficiencies s likely','immunodeficiencies is likely']],choices:{B:'Absence of circulating B cells in peripheral blood'}}],
 [64,{stem:[['PaC0;','PaCO₂']],choices:{
  A:'Hyperventilation to PaCO₂ less than 35 mm Hg should be used only for treatment of acute herniation.',
  B:'The goal range for severe TBI is PaCO₂ 30 to 40 mm Hg.',
  C:'Decreasing PaCO₂ leads to vasodilatation and improved cerebral blood flow.',
  E:'Prolonged duration of PaCO₂ less than 35 mm Hg requires advanced neuromonitoring.',
 }}],
 [70,{stem:[['base excess, 4 mEq/L','base excess, −4 mEq/L']]}],
 [74,{stem:[['beats/mi;','beats/min;']]}],
 [77,{stem:[['A-year-old girl was sustained','A 6-year-old girl sustained'],['5256.','52%.']]}],
 [78,{choiceText:[['Type | pneumocytes','Type I pneumocytes'],['Type Il pneumocytes','Type II pneumocytes']]}],
 [80,{stem:[["A 13-year-old boy's breathing room air","A 13-year-old boy breathing room air"]]}],
 [91,{stem:[['354,000/L','354,000/µL']]}],
 [93,{choices:{A:'They are seeking non-emergency treatment for their own asthma.'}}],
 [94,{stem:[['nitroprusside infusions titrated','nitroprusside infusion is titrated'],['noxious stimuli, Laboratory','noxious stimuli. Laboratory']]}],
 [95,{stem:[['Several hours after the transition, Settings are:','Several hours after the transition, the settings are:']]}],
 [96,{stem:[['pH, of 7.48','pH, 7.48']]}],
 [105,{stem:[['mechanism of action of the coordination of the active form','mechanism of action of the active form']]}],
 [107,{stem:[['on 21/min nasal cannula','on 2 L/min by nasal cannula']]}],
 [109,{stem:[['(L/min) ;','(L/min);']],choices:{C:'C'}}],
 [110,{stem:[['AG-year-old','A 6-year-old']],choices:{A:'Pentobarbital'}}],
 [113,{stem:[['8,000/L','8,000/µL'],['80,000/jL','80,000/µL']]}],
 [115,{stem:[['2 pg/kg/hr','2 µg/kg/hr'],['1 pg/kg/hr','1 µg/kg/hr']]}],
 [117,{stem:[['consideration for this','consideration for this patient?']]}],
 [118,{choices:{B:'Type II alveolar epithelial cells'}}],
 [119,{choices:{B:'IV propofol'}}],
 [121,{choices:{B:'Polyethylene glycol'}}],
 [122,{stem:[['10 g/kg/min','10 µg/kg/min']]}],
 [123,{stem:[['17.4 x 10/L','17.4 × 10⁹/L']]}],
 [124,{stem:[['capillary refill ime','capillary refill time']]}],
 [126,{stem:[['A-month-old','A 6-month-old']]}],
 [137,{stem:[['capillary refill His','capillary refill. His'],['Scv0,','ScvO₂'],['10 mm Hg, Which','10 mm Hg. Which']]}],
 [142,{stem:[['his creatinine 1.5','his creatinine is 1.5']]}],
 [144,{stem:[['IV 8-2 agonists','IV β2 agonists']]}],
 [149,{choices:{B:'Low T3, high T4, and high TSH'}}],
 [151,{stem:[['is most likely reason','is the most likely reason']]}],
 [153,{stem:[['antithrombin Ill','antithrombin III']],choiceText:[['clot- bound','clot-bound']]}],
 [158,{stem:[['t0.4','to 4']],choices:{B:'Prolong iTime.'}}],
 [162,{stem:[['should the anesthesiologist','should the anesthesiologist avoid?']]}],
 [167,{stem:[['following stage | Norwood palliation','following a stage I Norwood palliation'],['3.5 mim Blalock Taussig Shunt','3.5 mm Blalock-Taussig shunt'],['0.50 g/kg/min','0.50 µg/kg/min']],
  choices:{B:'Start epinephrine, 0.05 µg/kg/min.'}}],
 [168,{note:'The scan lists D-dimer in g/mL and B-type natriuretic peptide in pg/dL. These units are retained as printed.'}],
 [177,{stem:[['2.4t0','2.4 to'],['a eft ejection','a left ejection']]}],
 [181,{note:'The scan reports sodium and potassium in mEq/dL. The printed values and units are retained.'}],
 [187,{note:'Choice A gives the glucose unit as g/dL in the source. The value and unit are retained as printed.'}],
 [192,{stem:[['250,000 cells/mm^3 his','250,000 cells/mm³, his'],['cells/mm^3.','cells/mm³.']],
  note:'The scan reports the hematocrit as 17.6 g/dL. The value and unit are retained as printed.'}],
 [195,{stem:[['ejection fraction of 5%','ejection fraction of 55%'],['60 mL/m^2 His','60 mL/m². His']]}],
 [199,{stem:[['75/40 mm Hg, Blood','75/40 mm Hg. Blood'],['and her blood pressure 75/40','and her blood pressure is 75/40']]}],
]);

function applyTextEdits(value, edits) {
 for (const [original, replacement] of edits ?? []) {
  value = value.replace(original, replacement);
 }
 return value;
}

const figurePages = new Set([21,23,29,43,50,69,71,82,85,103,105,106,109,115,116,125,135,141,144,156,160,167,173,183,185]);
// Reviewed bounds as fractions of the full PDF page height.
const figureBounds = new Map([[23,[.15,.675]],[43,[.402,.568]],[103,[.402,.584]],[125,[.12,.42]],[135,[.355,.537]],[185,[.215,.375]]]);
// Source option centers on pages whose screenshot margins or clipped border defeat row detection.
const reviewedOptionCenters = new Map([[23,[1460,1523,1587,1650,1714]],[85,[859,923,986,1050,1115]],[125,[933,997,1060,1124,1188]],[185,[826,890,954,1017,1080]],[43,[1225,1304,1382,1460,1539]]]);
const overrides = new Map([
 [50,{choicePatches:{E:'Ependymoma'}}],
 [163,{choicePatches:{D:'Carbon monoxide inhalation'}}],
 [168,{choicePatches:{D:'Thrombocytopenia'}}],
 [175,{choicePatches:{D:'Reverse triggering occurs when the mode set on the ventilator induces an asynchronous patient response.'}}],
 [23,{choicePatches:{D:'Clobazam'}}],
 [43,{choicePatches:{E:'Increased circulating levels of bradykinin'}}],
 [87,{choicePatches:{D:'The curvilinear array probe uses higher frequency ranges and a fan-shaped probe for sector-shaped images.'}}],
 [195,{choicePatches:{C:'Pericardial effusion'}}],
 [62,{choicePatches:{E:'CBC'}}],
 [71,{choicePatches:{A:'Magnesium sulfate'}}],
 [182,{choicePatches:{C:'C'}}],
 [139,{scenario:'Which of the following immunosuppressants is matched correctly with its mechanism of action and adverse events?'}],
]);
// Reviewed against clipped source pages, with each matching question recorded in the audit.
const recoveredChoices = new Map([
 [71,{source:'PCCKMP 2019', questionId:16112, choices:{E:'Lidocaine'}}],
 [146,{source:'PCCKMP 2020', questionId:15099, choices:{E:'Junctional rhythm'}}],
 [151,{source:'PCCKMP 2019', questionId:16378, choices:{D:'Excessive pulmonary blood flow', E:'Residual aortic arch obstruction'}}],
 [163,{source:'PCCKMP 2020', questionId:15136, choices:{E:'Aspirin overdose'}}],
 [182,{source:'Self Assessment 2024', questionId:14021, choices:{E:'E'}}],
]);
const choiceNotes = new Map([
 [199,'The scan ends after choice C. Additional choices could not be verified.'],
]);
const pages = JSON.parse(await fs.readFile(path.join(TMP, 'tesseract.json'), 'utf8'));
function tsvLines(page, width, height) {
 const groups=new Map();
 for(const row of page.tsv.trim().split('\n').slice(1)){
  const f=row.split('\t');if(Number(f[0])!==5 || !f[11])continue;
  const key=f.slice(1,5).join(':');if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({x:Number(f[6])/width,top:Number(f[7])/height,right:(Number(f[6])+Number(f[8]))/width,bottom:(Number(f[7])+Number(f[9]))/height,text:f.slice(11).join('\t'),confidence:Number(f[10])/100});
 }
 return [...groups.values()].map(words=>({x:Math.min(...words.map(w=>w.x)),top:Math.min(...words.map(w=>w.top)),bottom:Math.max(...words.map(w=>w.bottom)),text:words.map(w=>w.text).join(' '),confidence:Math.min(...words.map(w=>w.confidence)),words})).sort((a,b)=>a.top-b.top||a.x-b.x);
}
if(pages.length !== 190) throw new Error(`Expected 190 pages; OCR has ${pages.length}`);
await fs.mkdir(ASSETS, {recursive:true});
const PAGE_DIRECTORY=path.join(TMP,'pages');
const groupConsecutiveRows = (rows) => {
  const segments = [];
  for (const row of rows) {
    const previous = segments.at(-1);
    if (previous && row <= previous[1] + 1) previous[1] = row;
    else segments.push([row, row]);
  }
  return segments;
};

const colorRows = (segments) => {
  const rows = [];
  for (let index = 0; index < segments.length; index += 1) {
    let [start, end] = segments[index];
    while (index + 1 < segments.length && segments[index + 1][0] - end <= 25) {
      end = segments[index += 1][1];
    }
    if (
      end - start < 35
      && index + 1 < segments.length
      && segments[index + 1][1] - start <= 135
      && segments[index + 1][0] - end >= 30
    ) {
      end = segments[index += 1][1];
    }
    if (end - start >= 20 && end - start <= 140) rows.push([start, end]);
  }
  return rows;
};

const longestRun = (data, info, y, predicate) => {
  let longest = 0;
  let current = 0;
  for (let x = 0; x < info.width; x += 1) {
    const offset = (y * info.width + x) * info.channels;
    if (predicate(data[offset], data[offset + 1], data[offset + 2])) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
  }
  return longest;
};

const analyzePage = async (pageNumber) => {
  const pagePath = path.join(PAGE_DIRECTORY, `page-${String(pageNumber).padStart(3, "0")}.jpg`);
  const { data, info } = await sharp(pagePath).raw().toBuffer({ resolveWithObject: true });
  const qualifyingRows = { neutral: [], green: [], red: [] };

  const predicates = {
    neutral: (red, green, blue) => {
      const value = (red + green + blue) / 3;
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      return value > 175 && value < 250 && chroma < 18;
    },
    green: (red, green, blue) => green > red + 7 && green > blue + 4 && green > 120,
    red: (red, green, blue) => red > green + 7 && red > blue + 4 && red > 120,
  };

  for (let y = 0; y < info.height; y += 1) {
    for (const [kind, predicate] of Object.entries(predicates)) {
      if (longestRun(data, info, y, predicate) > info.width * 0.72) qualifyingRows[kind].push(y);
    }
  }

  const greenRows = colorRows(groupConsecutiveRows(qualifyingRows.green));
  const redRows = colorRows(groupConsecutiveRows(qualifyingRows.red));
  const coloredRows = [
    ...greenRows.map((range) => ({ range, kind: "green" })),
    ...redRows.map((range) => ({ range, kind: "red" })),
  ];

  let boundaries = groupConsecutiveRows(qualifyingRows.neutral)
    .map(([start, end]) => Math.round((start + end) / 2))
    .filter((y) => y > info.height * 0.12 && y < info.height * 0.94);

  for (const { range } of coloredRows) {
    boundaries = boundaries.filter((y) => y < range[0] - 5 || y > range[1] + 5);
    boundaries.push(...range);
  }
  boundaries = [...new Set(boundaries)].sort((a, b) => a - b);

  const rowCandidates = [];
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const top = boundaries[index];
    const bottom = boundaries[index + 1];
    const height = bottom - top;
    if (height < 20 || height > 140) continue;
    rowCandidates.push({
      top,
      bottom,
      isCorrect: greenRows.some(([greenTop, greenBottom]) => (
        Math.abs(greenTop - top) < 7 && Math.abs(greenBottom - bottom) < 7
      )),
    });
  }

  const rowSequences = [];
  for (let index = 0; index < rowCandidates.length; index += 1) {
    const sequence = [rowCandidates[index]];
    for (let next = index + 1; next < rowCandidates.length && sequence.length < 5; next += 1) {
      const gap = rowCandidates[next].top - sequence.at(-1).bottom;
      if (gap >= 8 && gap <= 38) sequence.push(rowCandidates[next]);
      else if (gap > 38) break;
    }
    rowSequences.push(sequence);
  }

  return {
    height: info.height,
    width: info.width,
    rowSequences,
  };
};


const questions=[], audit=[];
for (const page of pages) {
 const pdfPage = Number(page.file.match(/\d+/)[0]);
 const metadata=await sharp(path.join(TMP,'pages',page.file)).metadata(); page.width=metadata.width;page.height=metadata.height;
 const lines=tsvLines(page,page.width,page.height);
 const header=lines.find(l=>/Question\s+\d+\s+(?:of|ot)\s+200/i.test(l.text));
 if(!header){ audit.push({pdfPage,status:lines.length?'unrecognized-page':'blank-page'}); continue; }
 const n=Number(header.text.match(/Question\s+(\d+)/i)[1]);
 const refMarker=lines.find(l=>l.top>header.bottom && /^(?:References|Reference)$/i.test(l.text));
 const cache=path.join(TMP,`analysis-${pdfPage}.json`);
 let analysis;try{analysis=JSON.parse(await fs.readFile(cache,'utf8'));}catch{analysis=await analyzePage(pdfPage);await fs.writeFile(cache,JSON.stringify(analysis));}
 const sequences=analysis.rowSequences.filter(s=>s.length>=3&&s.length<=5);
 const rows=sequences.filter(s=>s.some(r=>r.isCorrect)).sort((a,b)=>b.length-a.length)[0]??sequences.sort((a,b)=>b.length-a.length)[0];
 const reviewedRows=reviewedOptionCenters.get(pdfPage)?.map(y=>({top:y-28,bottom:y+28,isCorrect:false}));
 const optionLabels=(reviewedRows??rows??[]).map((row,i)=>({top:row.top/page.height,bottom:row.bottom/page.height,key:String.fromCharCode(65+i),isCorrect:row.isCorrect}));
 const fix=overrides.get(n)??{};
 if(optionLabels.length<3) { audit.push({pdfPage,questionNumber:n,status:'missing-options',labels:optionLabels}); continue; }
 const choices={}; const answerScores=[];
 const {data,info}=await sharp(path.join(TMP,'pages',page.file)).removeAlpha().raw().toBuffer({resolveWithObject:true});
 for(let i=0;i<optionLabels.length;i++){
  const label=optionLabels[i]; const next=optionLabels[i+1];
  const bottom=label.bottom;
  const texts=lines.flatMap(l=>l.words).filter(l=>l.x>.15 && (l.top+l.bottom)/2>=label.top && (l.top+l.bottom)/2<bottom && l.text!=='References');
  choices[label.key]=clean([label.rest,...texts.map(l=>l.text)].filter(Boolean).join(' ')).replace(new RegExp(`^(?:[JXV|]\\s+)?(?:[lI|]?${label.key}|${label.key==='D'?'oo':'___'})[.,:]?\\s+`,'i'),'');
  let green=0;
  for(let y=Math.max(0,Math.floor((label.top-.009)*info.height));y<Math.min(info.height,Math.ceil((label.bottom+.009)*info.height));y++){
   for(let x=Math.floor(info.width*.035);x<info.width*.94;x++){
    const k=(y*info.width+x)*info.channels;const [r,g,b]=[data[k],data[k+1],data[k+2]];
    if(g>r+12 && g>b+12 && g>65)green++;
   }
  }
  answerScores.push({key:label.key,green});
 }
 const sorted=[...answerScores].sort((a,b)=>b.green-a.green);
 const correctAnswer=fix.answer??optionLabels.find(l=>l.isCorrect)?.key??(sorted[0].green>100 && sorted[0].green>sorted[1].green*3?sorted[0].key:null);
 const chrome=l=>/Pediatric Multidisciplinary|Question\s+\d+\s+of|^Notes?$|^AA$|^References$/i.test(l.text)|| (l.x>.8 && l.text.length<8);
 let detectedFigureBounds;
 if(figurePages.has(pdfPage)) {
  const grayRows=[], darkRows=[];
  for(let y=Math.ceil((header.bottom+.02)*info.height);y<Math.floor((optionLabels[0].top-.012)*info.height);y++){
   let gray=0,dark=0;
   for(let x=Math.floor(info.width*.025);x<info.width*.975;x++){
    const k=(y*info.width+x)*info.channels;const r=data[k],g=data[k+1],b=data[k+2];
    if(Math.max(r,g,b)-Math.min(r,g,b)<8 && r>225 && r<250)gray++;
    if(r<180 && g<180 && b<180)dark++;
   }
   if(gray>info.width*.62)grayRows.push(y);
   if(dark>info.width*.52)darkRows.push(y);
  }
  const rows=[43,103,109,135].includes(pdfPage)?darkRows:(grayRows.length>15?grayRows:darkRows);
  if(rows.length)detectedFigureBounds=[(rows[0]-3)/info.height,(rows.at(-1)+4)/info.height];
  if(figureBounds.has(pdfPage))detectedFigureBounds=figureBounds.get(pdfPage);
 }
 let stemLines=lines.filter(l=>l.top>header.bottom+.015 && l.bottom<optionLabels[0].top-.004 && !chrome(l));
 if(figurePages.has(pdfPage)){
  // Figure text is preserved in the source crop; only left-aligned prose is transcribed.
  stemLines=stemLines.filter(l=>detectedFigureBounds ? l.bottom<detectedFigureBounds[0] || l.top>detectedFigureBounds[1] : l.x<.08);
 }
 let scenario=clean(stemLines.filter(l=>l.text.length>8).map(l=>l.text).join(' '));
 let refs=[];
 if(refMarker){
  const refLines=lines.filter(l=>l.top>refMarker.bottom+.003 && l.x<.98 && !chrome(l));
  for(const l of refLines){
   if(!refs.length || l.top-(refLines[refLines.indexOf(l)-1]?.bottom??l.top)>.008)refs.push(l.text);else refs[refs.length-1]+=' '+l.text;
  }
 }
 Object.assign(choices,fix.choicePatches??{});
 const recovery = recoveredChoices.get(n);
 if (recovery) {
  if (Object.keys(recovery.choices).some(key => Object.hasOwn(choices, key))) {
   throw new Error(`Recovered choices overlap the source for question ${n}`);
  }
  Object.assign(choices, recovery.choices);
 }

 const reviewed = reviewedItems.get(n);
 const oldScenario = fix.scenario ?? scenario;
 for (const [original] of reviewed?.stem ?? []) {
  if (!oldScenario.includes(original)) throw new Error(`Question ${n}: missing reviewed text ${original}`);
 }
 const reviewedScenario = reviewScanText(applyTextEdits(oldScenario, reviewed?.stem));
 const previousChoices = fix.choices ?? choices;
 const reviewedChoices = Object.fromEntries(Object.entries(previousChoices).map(
  ([key, value]) => [key, reviewScanText(reviewed?.choices?.[key] ?? applyTextEdits(value, reviewed?.choiceText))],
 ));
 const revisedOptions = Object.keys(reviewedChoices).filter(key => reviewedChoices[key] !== previousChoices[key]);
 const question={id:7000+n,title:`PMCCKAP 2022 Question ${n}`,scenario:reviewedScenario,choices:reviewedChoices,correctAnswer,correctAnswerText:correctAnswer?reviewedChoices[correctAnswer]:null,explanation:null,source:SOURCE,category:'PMCCKAP 2022'};
 if(refs.length)question.references=refs.map(clean);
 if (recovery) {
  const labels = Object.keys(recovery.choices);
  question.sourceNotes = [
   `${labels.length === 1 ? 'Choice' : 'Choices'} ${labels.join(' and ')} ${labels.length === 1 ? 'was' : 'were'} recovered from the matching item in ${recovery.source} (bank question ${recovery.questionId}). The marked answer is from the PMCCKAP 2022 scan.`,
  ];
 }
 if (choiceNotes.has(n)) question.sourceNotes = [choiceNotes.get(n)];
 if (reviewed?.note) question.sourceNotes = [...(question.sourceNotes ?? []), reviewed.note];

 if(figurePages.has(pdfPage)){
  const top=Math.max(...stemLines.filter(l=>l.top<optionLabels[0].top).map(l=>l.bottom))+.008;
  const bottom=optionLabels[0].top-.015;
  const bounds=figureBounds.get(pdfPage)??detectedFigureBounds??[top,bottom];
  const filename=`q${String(n).padStart(3,'0')}-question.jpg`;
  const figurePath=path.join(TMP,'figures',page.file.replace('.jpg','.png'));
  const meta=await sharp(figurePath).metadata();
  const cropTop=Math.max(0,Math.floor(bounds[0]*meta.height));
  const cropBottom=Math.min(meta.height,Math.ceil(bounds[1]*meta.height));
  if(cropBottom<=cropTop)throw new Error(`Invalid figure bounds on PDF page ${pdfPage}`);
  const crop=await sharp(figurePath).extract({left:Math.round(meta.width*.015),top:cropTop,width:Math.round(meta.width*.97),height:cropBottom-cropTop}).toBuffer();
  await sharp(crop).trim({threshold:15}).jpeg({quality:94}).toFile(path.join(ASSETS,filename));
  question.visuals={question:[{src:`/PICUMCQBANK/images/mcckap-2022/${filename}`,label:`Question ${n} source figure or table`,caption:`Figure or table supplied with PMCCKAP 2022 question ${n}.`}]};
 }
 questions.push(question);
 audit.push({pdfPage,questionNumber:n,status:correctAnswer?'ready':'missing-answer',choices:Object.keys(question.choices).length,answer:correctAnswer,answerScores,...(reviewedScenario !== oldScenario || revisedOptions.length ? {textReview:{scenario: reviewedScenario !== oldScenario, choices: revisedOptions}} : {}),...(reviewed?.note ? {sourceIssue:reviewed.note} : {}),...(recovery ? {recoveredChoices:recovery} : {}),...(choiceNotes.has(n) ? {choiceNote:choiceNotes.get(n)} : {}),references:refs.length,explanation:false,figure:figurePages.has(pdfPage),lowConfidence:lines.filter(l=>l.confidence<.7).map(l=>l.text)});
}
const present=new Set(audit.map(a=>a.questionNumber));
if(questions.length!==189 || questions.some(q=>!q.scenario || !q.correctAnswer || Object.values(q.choices).some(c=>!c)))throw new Error('Incomplete import: review the source before publishing.');
const summary={sourceSha256:'073e55c204e3fda1f0449099ea6a86f5f24815349079f2a9bd6a6f08dd68db2c',sourceFile:'PMCCKAP 2022.pdf',source:SOURCE,pdfPages:pages.length,questions:questions.length,missingQuestionNumbers:Array.from({length:200},(_,i)=>i+1).filter(n=>!present.has(n)),blankPages:audit.filter(a=>a.status==='blank-page').map(a=>a.pdfPage),missingAnswers:questions.filter(q=>!q.correctAnswer).map(q=>q.id-7000),withReferences:questions.filter(q=>q.references?.length).length,withExplanations:0,questionVisuals:questions.filter(q=>q.visuals).length,textCorrectedQuestions:audit.filter(a=>a.textReview).length,notes:'The supplied scan contains keyed answers and reference lists, but no explanatory commentaries. The PDF has 189 question pages and one blank page. The listed missing question numbers have no corresponding pages. Five items have choices recovered from reviewed matching bank questions.',items:audit};
await fs.writeFile(path.join(ROOT,'data/mcckap-2022-questions.ts'),`// Generated by scripts/import-mcckap-2022.mjs from the supplied PMCCKAP 2022 scan.\nimport type { Question } from '@/types/question';\n\nexport const mcckap2022Questions: Question[] = ${JSON.stringify(questions,null,2)};\n`);
await fs.writeFile(path.join(ROOT,'data/mcckap-2022-audit.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({...summary,items:undefined},null,2));
