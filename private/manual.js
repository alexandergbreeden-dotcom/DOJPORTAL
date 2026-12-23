(()=>{const modal=document.querySelector('dialog'),term=document.querySelector('#term'),results=document.querySelector('#results');
let items=[];
for(const sect of document.querySelectorAll('section:not(#home)')){
 let active={id:sect.id,name:sect.querySelector('h2').textContent,txt:''};items.push(active)
 for(const elem of sect.querySelector('article').children){
 if(elem.classList.contains('topic')){active={id:elem.id,name:elem.firstChild.textContent+'  '+elem.lastChild.textContent,txt:''};items.push(active)}
 else if(elem.classList.contains('directory')){for(let f of elem.children)items.push({id:f.id,name:f.firstChild.textContent+'  '+f.querySelector('b').textContent,txt:f.innerText})}
 else if(elem.tagName!='FOOTER')active.txt+=' '+elem.innerText
 }}
function fmt(s){return s.toLowerCase().replace(/doj[ -]?(\d)/g,'doj$1').replace(/\s+/g,' ').trim()}
function find(){
 results.replaceChildren();const q=fmt(term.value).replace(/^ref /,'');
 let list=items.filter(x=>fmt(x.name+' '+x.txt).includes(q)).sort((a,b)=>Number(fmt(b.name).includes(q))-Number(fmt(a.name).includes(q)));
 if(!list.length){const p=document.createElement('p');p.textContent='No matches. Try a section number, form ID or shorter term.';results.append(p)}
 for(let x of list){
 const a=document.createElement('a');a.href='#'+x.id;a.textContent=x.name;
 if(q&&x.txt){let t=x.txt.replace(/\s+/g,' ').trim(),idx=Math.max(0,fmt(t).indexOf(q)-30),sub=document.createElement('small');sub.textContent=(idx?'…':'')+t.slice(idx,idx+125)+(t.length>idx+125?'…':'');a.append(sub)}
 a.onclick=()=>modal.close();results.append(a)}results.scrollTop=0
}
function openSearch(){modal.showModal();term.value='';find();term.focus()}
document.querySelector('#finder').onclick=openSearch;
document.querySelector('#close').onclick=()=>modal.close();
term.oninput=find;term.onkeydown=e=>{if(e.key==='Enter')results.querySelector('a')?.click()};
document.addEventListener('keydown',e=>{if(e.key==='/'&&!modal.open&&!document.querySelector('main').hidden&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();openSearch()}})
})();