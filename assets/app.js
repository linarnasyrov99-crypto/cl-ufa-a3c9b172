const $ = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const page = Number(document.body.dataset.page)
for (const button of all('[data-filter]')) button.onclick = () => {
  const filter = button.dataset.filter
  for (const b of all('[data-filter]')) b.setAttribute('aria-pressed', b === button)
  for (const item of all('[data-group]')) item.hidden = filter !== '0' && !item.dataset.group.split(' ').includes(filter)
}
for (const button of all('th button')) button.onclick = () => {
  const index = button.parentNode.cellIndex
  const direction = button.textContent.includes('↑') ? -1 : 1
  const value = row => parseFloat(row.cells[index].textContent.replace('≈','').replace(',','.'))
  const rows = all('tbody tr').sort((a,b) => {
    const x = value(a), y = value(b)
    if (isNaN(x) || isNaN(y)) return Number(isNaN(x))-Number(isNaN(y))
    return (x-y)*direction
  })
  $('tbody').append(...rows)
  for (const b of all('th button')) b.textContent = b.textContent.slice(0,-1)+(b!==button?'↕':direction===1?'↑':'↓')
}
const round = Math.round
const fmt = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2})
const rub = n => fmt(round(n))+' ₽'
const scenarios = [['До спада',0,0],['Сейчас',0,0],['Осторожный',3,40],['Базовый',8,100],['Амбициозный',20,160]]
function model(x, extra=0, add=0) {
  const count = (x.count+extra)*30
  const price = x.price+add
  const revenue = round(count*price)
  const share = (100-x.cost-x.fees-x.other)/100
  const fixed = x.rent+x.staff
  const profit = round(revenue*share-fixed)
  return {count,price,revenue,share,fixed,profit}
}
function updated(x,extra,add){
  return model({...x,cost:x.cost+x.uplift,staff:x.staff+x.overhead},extra,add)
}
function networkEffect(x,base,trial){
  const active=x.network-x.close
  const saved=x.close*x.loss
  const invest=active*x.budget+x.close*x.exit
  const gain=trial.profit-base.profit+x.overhead
  const other=gain*x.spread/100-x.overhead
  const weight=active?1+(active-1)*x.spread/100:0
  const monthly=gain*weight-active*x.overhead+saved
  const first=round(monthly*12-gain*weight*x.ramp/2-invest)
  return {active,saved,invest,monthly,other,first}
}
function display(id,value,format=rub){
  const el = $('#'+id)
  el.textContent = typeof value==='string'?value:format(value)
  el.dataset.value = value
}
function calculate(){
  const x = {}
  let error=''
  for (const input of all('input')){
    if(!input.validity.valid || input.value===''){
      error='Проверь поле «'+input.parentNode.firstChild.textContent+'». Введи число от '+input.min+' до '+input.max+(input.step==='1'?' без дробной части.':'.')
      break
    }
    x[input.id]=input.valueAsNumber
  }
  if(!error && x.close>x.network)error='Закрываемых точек больше, чем всего в сети.'
  if(!error && x.cost+x.fees+x.other+x.uplift>100)error='Сумма долей затрат превышает 100%.'
  if(page===5 && !error && (x.count+x.extra<0 || x.price+x.add<0))error='Чек или число покупок после изменения меньше нуля.'
  $('#warn').textContent=error
  $('#results').hidden=!!error
  if(error)return
  const base=model(x)
  const {count,price,revenue,share,fixed,profit}=base
  if(!count || !price)$('#warn').textContent='Продаж на положительную сумму нет. Постоянные расходы сохраняются.'
  if(!share)$('#warn').textContent='Вся выручка уходит на переменные расходы.'
  display('profit',profit)
  display('sales',revenue)
  const options=page===5?[...scenarios,['Мой вариант',x.extra,x.add]]:scenarios
  $('tbody').innerHTML=options.map(([name,d,p],i)=>{
    const z=i===0?model({...x,count:1100000/9600,price:320}):i===1?base:updated(x,d,p)
    const cells=[name,fmt(z.count/30),rub(z.price),rub(z.revenue),rub(z.profit)]
    if(page===5)cells.push(i<2?'—':rub(networkEffect(x,base,z).first))
    return '<tr class="'+(i===(page===5?5:3)?'focus':'')+'">'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
  }).join('')
  if(page===3){
    display('year',profit*12)
    display('unit',count?fmt(profit/count)+' ₽':'Нет чеков')
    display('break',share?Math.ceil(fixed/share):fixed?'Недостижима':'0 ₽')
    display('daily',price*share?Math.ceil(fixed/(price*share*30)):fixed?'Недостижима':'0',String)
    $('#receipt').textContent=count? 'Из '+fmt(price)+' ₽ в среднем чеке на продукты и упаковку уходит '+fmt(price*x.cost/100)+' ₽, на франшизу '+fmt(price*x.fees/100)+' ₽, на прочие расходы '+fmt(price*x.other/100)+' ₽. На чек приходится '+fmt(fixed/count)+' ₽ постоянных расходов.':'Без чеков нельзя распределить постоянные расходы.'
    const impacts=[['Чек +100 ₽ за счёт еды',model(x,0,100).profit-profit],['Ещё 8 чеков в день',model(x,8).profit-profit],['Аренда дешевле на 10%',round(x.rent*.1)]].sort((a,b)=>b[1]-a[1])
    $('#levers').innerHTML=impacts.map(([n,v])=>'<div><b>+'+rub(v)+'</b><span>'+n+'</span></div>').join('')
  }else{
    const z=updated(x,x.extra,x.add)
    const delta=z.profit-profit
    const {active,saved,invest,monthly,other,first}=networkEffect(x,base,z)
    display('after',z.profit)
    display('newSales',z.revenue)
    display('annual',delta*12)
    display('net',round(monthly*12))
    display('first',first)
    display('months',!active?'Нет точек':delta<=0?'Не окупится':!x.budget?'Без вложений':fmt(x.budget/delta)+' мес.')
    const detail=active===0?'Учитываем только закрытия.':active===1?'Одна активная точка.':
      'Флагман '+rub(delta)+', на каждую из остальных ('+(active-1)+') приходится '+rub(other)+'.'
    $('#total').textContent='Остаётся точек: '+active+'. Изменение за месяц после разгона '+rub(monthly)+'. '+detail+' Экономия от закрытий '+rub(saved)+' в месяц. Разово '+rub(invest)+'.'
    const minimum=z.share>0?Math.ceil((30000+profit+z.fixed)/z.share):null
    $('#threshold').textContent=!active?'':minimum!==null?
      'Чтобы прибавить 30 000 ₽ в месяц на флагмане, нужна выручка от '+rub(minimum)+'. '+(delta>=30000?'Порог пройден по модели.':'До порога не хватает '+rub(30000-delta)+' прибыли.'):'При нулевой марже рост продаж не покроет порог.'
    const decision=(label,increment)=>{
      const quarter=round((increment+x.overhead)*(x.ramp>3?4.5/x.ramp:3-x.ramp/2)-3*x.overhead-x.budget)
      const advice=increment<=0?'Обновление не даёт прироста.':quarter<0?'За 90 дней затраты не вернутся.':'За 90 дней бюджет покрыт по модели.'
      return '<article><h3>'+label+'</h3>Прирост за месяц после разгона '+rub(increment)+'. За 90 дней после вложений <b>'+rub(quarter)+'</b>. '+advice+'</article>'
    }
    $('#decision').innerHTML=active?decision('Флагман',delta)+(active>1?decision('Одна другая точка',other):''):'При закрытии всех адресов обновление не проводится.'
    if(!x.network)$('#warn').textContent='В сети нет точек. Показан расчёт одной условной кофейни.'
  }
}
if([3,5].includes(page)){
  for(const input of all('input'))input.oninput=calculate
  const preset=values=>{
    for(const el of all('input'))el.value=values[el.id]??el.defaultValue
    calculate()
  }
  $('#reset').onclick=()=>preset({})
  if(page===5){
    $('#pilot').onclick=()=>preset({network:1,extra:2,add:(4*240/(Number($('#count').defaultValue)+2)).toFixed(6),overhead:6000,budget:20000})
    $('#stress').onclick=()=>preset({uplift:5,overhead:40000})
  }
  calculate()
}
if(page===7){
  const preview=()=>{
    const option=$('select').selectedOptions[0]
    const qty=$('input')
    $('#order').textContent=qty.validity.valid?option.textContent+' × '+qty.value+' · Итого '+rub(option.value*qty.value)+'. Только расчёт. Заказ не отправлен.':'Укажи количество от 1 до 20.'
  }
  preview()
  $('#preview').onclick=preview
  $('select').onchange=preview
  $('input').oninput=preview
  for(const el of all('[data-choice]'))el.onclick=()=>{$('select').selectedIndex=Number(el.dataset.choice);preview();$('select').focus()}
}
