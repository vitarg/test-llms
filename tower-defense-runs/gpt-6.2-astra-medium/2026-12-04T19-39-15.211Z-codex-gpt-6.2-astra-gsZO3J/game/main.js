import { View, towerPortraits } from './view.js'
import { Battle, TOWERS } from './battle.js'
import { Sound } from './audio.js'
import { icon, crest } from './icons.js'

const $ = id => document.getElementById(id)
const maps = ['Аргунское ущелье','Лесная переправа','Седой перевал']
const chapters = ['I','II','III']
const tactics = [
  'Пехота идёт к поселению через мост. Стрелковая башня у изгиба дороги успеет сделать несколько выстрелов.',
  'Всадники подходят группами. Держите длинный участок дороги под огнём и оставьте резерв на усиление у поселения.',
  'К селению ведут две дороги. Орудие сдержит плотный строй пехоты, а дозорная башня достанет гвардию издалека.'
]
const roles = ['Быстрый огонь','Дальний бой','Урон по площади']
const troops = { infantry:'Пехота', cavalry:'Конница', guard:'Гвардия' }
const storage = {
  get(key,fallback) { try { return localStorage.getItem('gory.'+key) ?? fallback } catch { return fallback } },
  set(key,val) { try { localStorage.setItem('gory.'+key,val) } catch { /* Storage is optional for private sessions. */ } }
}
let unlocked = Math.max(0, Math.min(2, Number(storage.get('unlocked',0)) || 0))
let level = Math.max(0, Math.min(unlocked, Number(storage.get('map',0)) || 0))
let battle, view, chosen=0, inspected=-1, speed=1, resumeAfterModal=false, toastTimer
let leaks = {}, laneLosses=[], outcomeTimer, lastFrame=performance.now()
const sound = new Sound()
sound.enabled = storage.get('sound','on')==='on'
const dialog=$('modal')
const art = towerPortraits()

$('crest').innerHTML=crest
$('campaign').innerHTML=icon('map')+'Кампания'
$('help').innerHTML=icon('help')
$('close').innerHTML=icon('cross',16)
$('money-icon').innerHTML=icon('coins',25)
$('health-icon').innerHTML=icon('shield',25)
$('build-icon').innerHTML=icon('tower')
$('recon-icon').innerHTML=icon('scope')
$('scroll-key').innerHTML=icon('mouse',13)+'Колесо — масштаб'
for(const [id,symbol] of [['home','target'],['zoom-out','minus'],['zoom-in','plus']]) $(id).innerHTML=icon(symbol,16)
$('cards').innerHTML=TOWERS.map((t,i)=>`<button class="tower-card" data-type="${i}" title="${t.description} Дальность ${t.range}. Улучшение стоит ${t.upgrade}. ${t.benefit}"><img src="${art[i]}" alt=""><span class="card-copy"><b>${t.name}</b><span class="role">${roles[i]}</span><span class="price">${icon('coins',16)}${t.cost}</span></span><span class="hotkey">${i+1}</span></button>`).join('')

function toast(msg) {
  $('toast').textContent=msg
  $('toast').classList.add('shown')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').classList.remove('shown'),3000)
}
function startMap(index) {
  clearTimeout(outcomeTimer)
  if(dialog.open) closeDialog()
  view?.dispose()
  level=index
  storage.set('map',index)
  leaks={}; laneLosses=[]; chosen=0; inspected=-1; speed=1
  $('map-name').textContent=maps[level]
  $('chapter').textContent='Глава '+chapters[level]+' / III'
  $('zoom').textContent='100%'
  $('toast').classList.remove('shown')
  view = new View($('world'),level,onPad,value=>$('zoom').textContent=Math.round(value*100)+'%')
  battle = new Battle(level,view.map,onEvent)
  view.select(chosen)
  view.frame(battle,0)
  render()
}
function onEvent(name,data) {
  if(['fire','kill','leak'].includes(name)) view[name](data)
  sound.play(name,name==='finish'?data.outcome:data.type)
  if(name==='fire') return
  if(name==='leak') {
    const {kind,path}=data.enemy
    const lane=battle.routes.indexOf(path)
    leaks[kind]=(leaks[kind]||0)+1
    laneLosses[lane]=(laneLosses[lane]||0)+(kind==='guard'?2:1)
    toast(troops[kind]+' у поселения'+(battle.routes.length>1?' · подход '+(lane+1):'')+' · −'+(kind==='guard'?2:1)+' прочности')
  }
  if(name==='waveEnd') toast('Волна отражена · +'+data.reward+' в казну')
  if(name==='finish') {
    if(data.outcome==='win') {
      unlocked=Math.max(unlocked,Math.min(2,level+1))
      storage.set('unlocked',unlocked)
      storage.set('won'+level,'1')
    }
    outcomeTimer=setTimeout(showResult,360)
  }
  if(name==='kill') { renderFunds(); return }
  render()
}
function choose(type) {
  chosen=type; inspected=-1
  view.select(type); render()
}
function onPad(pad) {
  if(dialog.open||battle.outcome) return
  const tower=battle.towers.find(t=>t.pad===pad)
  if(tower) {
    inspected=pad; chosen=tower.type; view.select(chosen,pad); render(); return
  }
  if(battle.paused) {view.select(chosen,pad); toast('Снимите паузу, чтобы построить башню'); return}
  if(battle.money<TOWERS[chosen].cost) {toast('Для постройки нужно ещё '+(TOWERS[chosen].cost-battle.money)+' монет'); return}
  if(battle.build(pad,chosen)) {
    inspected=-1; view.select(chosen)
    toast(TOWERS[chosen].name+' башня построена'); render()
  }
}
function renderFunds() {
  $('money').textContent=battle.money
  document.querySelectorAll('.tower-card').forEach((el,i)=>el.classList.toggle('too-costly',battle.money<TOWERS[i].cost))
  const upgrade=$('upgrade')
  if(upgrade && inspected!==-1) upgrade.disabled=battle.paused||battle.money<TOWERS[chosen].upgrade
}
function render() {
  $('hp').textContent=battle.hp
  $('campaign-progress').textContent='Открыто глав '+(unlocked+1)+' / 3'
  $('phase').textContent=battle.outcome?(battle.outcome==='win'?'Победа':'Поражение'):battle.paused?'Пауза':battle.active?'В бою':'Подготовка'
  $('phase').classList.toggle('active',battle.active)
  $('map-hint').innerHTML=icon(battle.active?'shield':'info',15)+(battle.paused?'Бой на паузе · можно осмотреть карту':battle.active?'Защитите поселение от прорыва':battle.towers.length?'Усильте оборону или начните волну':'Нажмите на площадку с «+», чтобы построить башню')
  $('wave-label').textContent='Волна '+(battle.active?battle.wave:Math.min(battle.total,battle.wave+1))+' / '+battle.total
  $('scouts').innerHTML=Object.entries(battle.scout()).filter(([,n])=>n).map(([k,n])=>`<span class="scout">${icon(k,17)}${troops[k]} <b>×${n}</b></span>`).join('')+'<button id="intel" title="Сводка разведки" aria-label="Сводка разведки">'+icon('info',15)+'</button>'
  $('intel').onclick=showIntel
  $('start-wave').innerHTML=icon(battle.active?'flag':'play',16)+(battle.active?'Волна идёт':'Начать волну')
  $('start-wave').disabled=battle.active||battle.paused||!!battle.outcome
  $('pause').innerHTML=icon(battle.paused?'play':'pause',15)
  $('pause').setAttribute('aria-label',battle.paused?'Снять паузу':'Пауза')
  $('pause').classList.toggle('held',battle.paused)
  $('speed').textContent=speed+'×'
  $('sound').innerHTML=icon(sound.enabled?'sound':'mute')
  $('sound').title=sound.enabled?'Выключить звук':'Включить звук'
  $('sound').setAttribute('aria-label',$('sound').title)
  document.querySelectorAll('.tower-card').forEach((el,i)=>{
    el.classList.toggle('chosen',i===chosen)
    el.setAttribute('aria-pressed',String(i===chosen))
  })
  const tower=battle.towers.find(t=>t.pad===inspected)
  $('inspect').hidden=!tower
  if(tower) {
    const spec=TOWERS[tower.type]
    $('inspect').innerHTML=`<button class="dismiss" aria-label="Закрыть сведения">${icon('cross',15)}</button><h3>${spec.name} · ${chapters[tower.level-1]}</h3><p>${spec.description}</p>`+
      (tower.level===1?`<p>${spec.benefit}</p><button class="upgrade" id="upgrade">${icon('up',15)}Улучшить ${icon('coins',14)} ${spec.upgrade}</button>`:'<p>Башня полностью улучшена</p>')
    $('inspect').querySelector('.dismiss').onclick=()=>choose(chosen)
    if($('upgrade')) $('upgrade').onclick=()=>{if(battle.upgrade(inspected))toast('Башня улучшена до II уровня')}
  }
  renderFunds()
}
function openDialog(title,symbol,body,closeable=true) {
  if(!dialog.open){resumeAfterModal=!battle.paused;battle.paused=true;dialog.showModal()}
  $('modal-title').textContent=title
  $('modal-symbol').innerHTML=icon(symbol,27)
  $('modal-body').innerHTML=body
  $('close').hidden=!closeable
  render()
}
function closeDialog() {
  dialog.close()
  if(resumeAfterModal)battle.paused=false
  resumeAfterModal=false
  render()
}
function showMaps() {
  openDialog('Кампания','map',maps.map((name,i)=>`<button class="map-option" data-map="${i}" ${i>unlocked?'disabled':''}><b>${chapters[i]}</b><span>${name}</span>${icon(i>unlocked?'lock':storage.get('won'+i,'0')==='1'?'check':'arrow',17)}</button>`).join('')+'<p class="hint-info">Следующая карта откроется после победы.</p>')
  document.querySelectorAll('[data-map]').forEach(el=>el.onclick=()=>{
    const index=Number(el.dataset.map)
    if(index===level&&!battle.outcome&&!(battle.towers.length||battle.wave)){closeDialog();return}
    if((battle.towers.length||battle.wave)&&!battle.outcome) {
      openDialog('Начать карту заново?','map','<p>Текущие постройки и ход боя будут сброшены. Открытые главы сохранятся.</p><button class="primary" id="confirm-map">Начать карту</button>')
      $('confirm-map').onclick=()=>startMap(index)
    }else startMap(index)
  })
}
function showIntel() {
  const routes=battle.scoutRoutes?.()||[battle.scout()]
  openDialog('Сводка разведки','scope','<p>'+tactics[level]+'</p>'+routes.map((r,i)=>'<p><b>Подход '+(i+1)+'</b><br>'+Object.entries(r).filter(([,n])=>n).map(([k,n])=>troops[k]+' ×'+n).join(' · ')+'</p>').join(''))
}
function showResult() {
  const won=battle.outcome==='win', final=won&&level===2
  const most=Object.entries(leaks).sort((a,b)=>b[1]-a[1])[0]?.[0]
  const weakLane=laneLosses.indexOf(Math.max(...Array.from(laneLosses,n=>n||0)))+1
  const laneNote=battle.routes.length>1&&weakLane?' Подход '+weakLane+' стоил селению '+laneLosses[weakLane-1]+' ед. прочности.':''
  const advice={infantry:'Постройте орудийную башню у изгиба дороги, чтобы накрыть плотную группу.',cavalry:'Быстрые всадники ушли из-под огня. Прикройте последний поворот дозорной башней.',guard:'Гвардия выдержала частые выстрелы. Усильте дозорную башню перед поселением.'}
  openDialog(final?'Кампания пройдена':won?'Поселение выстояло':'Оборона прорвана',won?'shield':'flag',
    '<p>'+(won?maps[level]+'. Все волны отражены. Прочность поселения — '+battle.hp+' из 20.':'До поселения чаще всего доходила '+(troops[most]||'пехота').toLowerCase()+'.'+laneNote+' '+(advice[most]||tactics[level]))+'</p><button class="primary" id="result-go">'+(final?'К картам кампании':won?'Следующая глава':'Переиграть карту')+'</button>',false)
  $('result-go').onclick=()=>final?showMaps():startMap(won?level+1:level)
}
function pause() {if(!battle.outcome){battle.paused=!battle.paused;render()}}
$('cards').onclick=e=>{const el=e.target.closest('[data-type]');if(el)choose(Number(el.dataset.type))}
$('campaign').onclick=showMaps
$('help').onclick=()=>openDialog('Как защитить поселение','shield','<p>Горная Чечня, XIX век. В этом вымышленном эпизоде вы защищаете селение от имперского отряда.</p><ol><li>Выберите башню. Наведите мышь на «+», чтобы увидеть дальность и участок дороги под огнём. Нажмите для постройки.</li><li>Откройте сводку разведки и нажмите «Начать волну». Каждый прорыв уменьшает прочность поселения.</li><li>За побеждённых врагов и отражённые волны вы получаете монеты. Нажмите на построенную башню, чтобы улучшить её.</li></ol><p>Колесо приближает карту. WASD и перетаскивание правой кнопкой перемещают камеру. Пробел ставит бой на паузу.</p>')
$('sound').onclick=()=>{sound.setEnabled(!sound.enabled);storage.set('sound',sound.enabled?'on':'off');render()}
$('close').onclick=closeDialog
dialog.addEventListener('cancel',e=>{e.preventDefault();if(!$('close').hidden)closeDialog()})
dialog.onclick=e=>{if(e.target===dialog&&!$('close').hidden){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog()}}
$('start-wave').onclick=()=>battle.start()
$('pause').onclick=pause
$('speed').onclick=()=>{speed=speed===1?2:1;render()}
$('zoom-in').onclick=()=>view.zoom(1.2)
$('zoom-out').onclick=()=>view.zoom(1/1.2)
$('home').onclick=()=>view.home()
window.addEventListener('pointerdown',()=>sound.unlock(),{once:true})
window.addEventListener('keydown',e=>{
  if(dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
  sound.unlock()
  if(e.code==='Space'){e.preventDefault();pause()}
  if(['Digit1','Digit2','Digit3'].includes(e.code))choose(Number(e.code.slice(-1))-1)
  if(e.code==='Escape')choose(chosen)
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&battle?.active&&!battle.paused){battle.paused=true;render()}
  lastFrame=performance.now()
})
startMap(level)
function frame(time) {
  const dt=Math.min(.5,Math.max(0,(time-lastFrame)/1000))
  lastFrame=time
  if(!document.hidden){battle.tick(dt*speed);view.frame(battle,dt)}
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
