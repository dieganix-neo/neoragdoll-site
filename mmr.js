const floors=[[-100,119,138,157,169,179,198,217,232,239,258,277,291,299,318,337,352,359,378,397,411,419,438,457,472,479,498,517,533,539,558,577,593,599,618,637,653,659,678,697,712,719,738,757,772,779,798,817,835,844,868,892,914,924,948,972,994,1004,1028,1052,1075,1095,1128,1162,1195,1214,1248,1282,1314,1335,1368,1402,1435,1462,1498,1537,1575,1601,1638,1677,1715,1744,1788,1832,1860],[-100,119,138,157,175,179,198,217,235,239,258,277,295,299,318,337,355,359,378,397,415,419,438,457,475,479,498,517,535,539,558,577,595,599,618,637,655,659,678,697,715,719,738,757,775,779,798,817,835,844,868,892,915,924,948,972,995,1004,1028,1052,1075,1094,1128,1162,1195,1214,1248,1282,1315,1335,1368,1402,1435,1460,1500,1537,1575,1600,1638,1677,1712,1745,1788,1832,1862],[-100,114,128,143,145,159,178,197,215,219,238,257,275,279,298,317,335,339,358,377,395,399,418,437,455,459,478,497,515,519,538,557,575,579,598,617,635,639,658,677,695,699,718,737,755,759,778,797,815,819,838,857,875,879,898,917,934,939,958,977,994,999,1018,1037,1048,1059,1078,1097,1107,1119,1138,1157,1166,1180,1198,1217,1226,1240,1258,1277,1288,1300,1319,1336,1341]];
const tiers=['Bronze','Silver','Gold','Platinum','Diamond','Champion','Grand Champion','Supersonic Legend'];
const roman=['I','II','III','IV'];
function nameOf(i){return tiers[Math.floor(i/3)]+(i===21?'':' '+roman[i%3])}
function calculate(mode,value,gain){
 const table=floors[mode],index=table.findLastIndex(x=>x<=value),rank=Math.floor(index/4);
 const nextTier=rank-rank%3+3;
 const firstGoal=rank+1===nextTier ? index+1 : (rank+1)*4;
 const targets=[...new Set([firstGoal,nextTier*4])].filter(i=>i<table.length).map(i=>{
   const label=i%4 ? 'Division '+roman[i%4] : nameOf(i/4);
   const cutoff=table[i],gap=cutoff-value,wins=Math.ceil(gap/gain);
   return '<div class="target"><div>'+label+'<small>'+cutoff+' MMR · +'+gap+' needed</small></div><strong>'+wins+(wins===1?' win':' wins')+'</strong></div>';
 });
 return '<img alt="" src="/badges/'+(rank+1)+'.png"><b>'+nameOf(rank)+'</b><div>'+(rank===21?'Highest rank reached':'Division '+roman[index%4])+'</div>'+targets.join('');
}
const get=id=>document.getElementById(id);
function update(){
 const rating=get('rating'),gain=get('gain');
 get('rank-result').innerHTML=!rating.validity.valid?'<p>Enter a whole MMR from −100 to 9999.</p>':!gain.validity.valid?'<p>Enter 1–100 MMR per win.</p>':calculate(get('playlist').selectedIndex,rating.valueAsNumber,gain.valueAsNumber);
}
get('rank-open').onclick=()=>{update();get('rank').showModal();if(!get('rl-calc').hidden)get('rating').select()};
get('rank').oninput=update;
document.querySelectorAll('.tools-actions button').forEach(b=>b.onpointermove=e=>b.style.setProperty('--x',e.clientX-b.getBoundingClientRect().left+'px'));
