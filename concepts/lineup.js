// Opt-in comparison layout. Reuse the prototypes' controls and chart handlers.
function applyLineup(page){
 const main=document.querySelector('main')
 const find=s=>main.querySelector(s)
 const all=s=>[...main.querySelectorAll(s)]
 const isProbe=page==='probe',isGrill=page==='grill'
 const title=isProbe?find('.bar .id').textContent+' · '+find('.bar b').textContent:isGrill?'Ironwood 885':'Iron Maven'
 document.title=isProbe||isGrill?title+' · Iron Maven':title
 document.body.classList.add('rework')
 main.style.setProperty('--accent',isProbe?'var(--tone)':'var(--ice)')
 const head=document.createElement('div')
 head.className='titlebar'
 head.innerHTML='<b>'+title+'</b><span>Demo · 2h cook</span>'
 const hero=document.createElement('div')
 hero.className='mast'
 if(isProbe||isGrill){
  const previous=find(isProbe?'.bar':'header')
  const editor=find(isProbe?'.target':'.set')
  editor.classList.add('editor')
  editor.firstChild.nodeValue='Edit target '
  const level=find(isProbe?'.split strong':'header strong')
  const detail=previous.querySelector(isProbe?'.batt':'#phase')
  const info=document.createElement('div')
  info.innerHTML='<div class="headline">'+(isProbe?'Food':'Chamber · ')+'</div>'
  info.firstChild.append(detail)
  info.append(level)
  hero.append(info,editor)
  if(isProbe){
   const eta=find('#eta')
   head.lastChild.replaceWith(eta)
   find('.split').remove()
   const vals=all('.strip b').map(b=>parseInt(b.textContent))
   const stats=document.createElement('div')
   stats.className='probe-info'
   const internal=vals.slice(0,5)
   stats.innerHTML=`<span>Coldest<b>S${internal.indexOf(Math.min(...internal))+1}</b></span><span>Warmest<b>S${internal.indexOf(Math.max(...internal))+1}</b></span><span>Spread<b>${Math.max(...internal)-Math.min(...internal)}°</b></span>`
   find('.art').after(stats)
   find('.key').classList.add('actions')
  }else{
   head.lastChild.replaceWith(find('.fuel'))
   const footer=find('footer'),test=find('.test')
   footer.after(find('.modes'),find('.extras'),...all('.edit'))
   test.replaceChildren(find('#fail'))
  }
  const back=previous.querySelector('a')
  back.href='gauge-09.html'+location.search
  head.firstChild.prepend(back)
  previous.remove()
  main.prepend(hero)
 }else{
  const heat=find('.heat')
  heat.className='mast overview'
  const current=heat.querySelector('strong'),goal=heat.querySelector('.goal'),fuel=heat.querySelector('.fuel'),fire=heat.querySelector('.fire')
  heat.innerHTML='<div><div class="headline">Ironwood 885</div></div><div></div>'
  heat.querySelector('.headline').prepend(fire)
  heat.firstChild.append(current)
  goal.prepend('Set ')
  heat.lastChild.append(goal,fuel)
 }
 if(!isProbe){
  const actions=document.createElement('div')
  actions.className='actions'
  const labels=isGrill?['All','Chamber','Probe air']:['All','Food','Grill']
  actions.innerHTML='<div class="filters" role="group" aria-label="Chart readings">'+labels.map(label=>'<button>'+label+'</button>').join('')+'</div>'
  find('section').before(actions)
  const btns=all('.filters button')
  btns.forEach((b,i)=>{
   b.setAttribute('aria-pressed',i===0)
   b.onclick=()=>{
    btns.forEach(el=>el.setAttribute('aria-pressed',el===b))
    if(isGrill){ambient=i!==1;airOnly=i===2}
    else overviewMode=i
    draw()
   }
  })
 }
 const zoom=find('footer button:last-child')
 zoom.title='Reset to full cook'
 find('.actions').append(zoom)
 find('footer').remove()
 if(page!=='home')main.prepend(head)
 if(theme)finishScreen(main,page)
}
