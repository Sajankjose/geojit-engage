import {esc,field,select,panel,metric,empty} from './ui.js';
import {uid} from './model.js';

const categories=['Venue','Print collaterals','Catering','Travel','Presenter','Audio and video','Other'];
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
const money=value=>currency.format(value/100);
const numberField=(label,name,value)=>field(label,name,value==null?'':value/100,'number','min="0" max="999999999" step="0.01"');
const items=e=>e.budget?.expenses||[];

export function budgetTotals(e){
  const expenses=items(e);
  return {limit:e.budget?.limit??null,planned:expenses.reduce((sum,x)=>sum+x.planned,0),
    actual:expenses.reduce((sum,x)=>sum+(x.actual??0),0),pending:expenses.filter(x=>x.actual==null).length};
}

function expenseForm(e,x={}){
  return `<form id="expense-${esc(x.id||'new')}" data-budget="expense" data-event="${esc(e.id)}" data-item="${esc(x.id||'')}" data-version="${e.budget?.version||0}">
    <div class="cols">${select('Category','category',categories,x.category)}${field('Expense description','description',x.description||'','text','required maxlength="180"')}
    ${numberField('Planned amount (₹)','planned',x.planned??0)}${numberField('Actual amount (₹)','actual',x.actual)}
    ${field('Vendor (optional)','vendor',x.vendor||'','text','maxlength="120"')}${field('Invoice reference (optional)','reference',x.reference||'','text','maxlength="100"')}</div>
    <button>${x.id?'Save changes':'Add expense'}</button></form>`;
}

export function budgetView(e,editable=false){
  const t=budgetTotals(e);
  const balance=t.limit===null?'—':money(t.limit-t.actual);
  const metrics='<div class="metrics">'+metric('Event budget',t.limit===null?'Not set':money(t.limit))+metric('Planned expenses',money(t.planned))+metric('Actual expenses',money(t.actual))+metric('Balance after actuals',balance)+'</div>';
  const rows=items(e).map(x=>`<tr><th scope="row">${esc(x.description)}<div class="sub">${esc(x.category)}</div></th><td>${esc(x.vendor||'—')}</td><td>${esc(x.reference||'—')}</td><td>${money(x.planned)}</td><td>${x.actual==null?'Pending':money(x.actual)}</td></tr>`).join('');
  const details=rows?`<div class="ledger-scroll"><table class="ledger"><thead><tr><th>Expense</th><th>Vendor</th><th>Invoice</th><th>Planned</th><th>Actual</th></tr></thead><tbody>${rows}</tbody></table></div>`:empty('No expenses recorded for this event.');
  let html=metrics+details;
  if(t.pending)html+=`<p class="sub">Actual amount pending for ${t.pending} expense${t.pending===1?'':'s'}.</p>`;
  if(t.limit!==null && t.planned>t.limit)html+='<p>Planned expenses exceed the event budget by '+money(t.planned-t.limit)+'.</p>';
  if(!editable)return html;
  const edit=items(e).map(x=>`<details><summary>Edit ${esc(x.description)}</summary>${expenseForm(e,x)}
    <button type="button" class="secondary" data-action="remove-expense" data-value="${esc(x.id)}" data-version="${e.budget.version}">Remove expense</button></details>`).join('');
  return panel('Budget overview',html)+panel('Set event budget',`<form id="budget-limit" data-budget="limit" data-event="${esc(e.id)}" data-version="${e.budget?.version||0}">${numberField('Budget limit (₹)','limit',t.limit)}<button>Save budget limit</button></form>`)+panel('Record an expense',expenseForm(e))+ (edit?panel('Update expenses',edit):'');
}

function paise(value){
  if(value==='')return null;
  if(!/^\d+(\.\d{1,2})?$/.test(value)||Number(value)>999999999)throw new Error('Enter a non-negative rupee amount with up to two decimal places.');
  return Math.round(Number(value)*100);
}

export function updateBudget(e,form,data){
  const budget=e.budget||{expenses:[],version:0};
  if(budget.version!==Number(form.dataset.version))throw new Error('The budget has changed. Reopen the event budget to review the latest figures.');
  let action;
  if(form.dataset.budget==='limit'){
    budget.limit=paise(data.limit);action='Updated event budget limit';
  }else{
    if(!data.description.trim()||!categories.includes(data.category))throw new Error('Enter an expense description and category.');
    const id=form.dataset.item;
    const expense={id:id||uid(),category:data.category,description:data.description.trim(),vendor:data.vendor.trim(),reference:data.reference.trim(),planned:paise(data.planned)??0,actual:paise(data.actual)};
    if(id){
      const index=budget.expenses.findIndex(x=>x.id===id);
      if(index<0)throw new Error('This expense is no longer available.');
      budget.expenses[index]=expense;
    }else budget.expenses.push(expense);
    action=(id?'Updated expense · ':'Added expense · ')+expense.description;
  }
  budget.version++;
  e.budget=budget;
  return action;
}
