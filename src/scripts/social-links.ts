const API='https://asfiyae-admin-api.m14m1389kh.workers.dev/api/site/social';
async function syncSocialLinks(){
 try{
  const response=await fetch(API,{cache:'no-store'});if(!response.ok)return;
  const payload=await response.json();if(!Array.isArray(payload.links))return;
  const links=new Map(payload.links.map(item=>[item.id,item]));
  document.querySelectorAll('[data-social-id]').forEach(node=>{
   const item=links.get(node.getAttribute('data-social-id')||'');
   if(!item||!item.url){node.hidden=true;return}
   node.hidden=false;node.setAttribute('href',item.url);node.setAttribute('target','_blank');node.setAttribute('rel','noopener noreferrer');
  });
  document.querySelectorAll('[data-social-card]').forEach(card=>{const item=links.get(card.getAttribute('data-social-card')||'');card.hidden=!item||!item.url});
 }catch{}
}
document.addEventListener('astro:page-load',syncSocialLinks);syncSocialLinks();
