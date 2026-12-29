import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAppointmentUpdate} from '../supabase/functions/_shared/appointment-update-email.mjs';
import {readFileSync} from 'node:fs';
const payload={code:'A'.repeat(32),reference:'FIXTURE',business_name:'Demo',client_name:'Prueba',staff_name:'Alex',service_name:'Corte',date:'2030-01-04',start_min:780,price:100,before:{business_name:'Demo',staff_name:'Alex',service_name:'Corte',date:'2030-01-03',start_min:600,price:100}};
test('updated email contains struck previous data, arrow, current date, management link',()=>{
 const m=renderAppointmentUpdate('change',payload,'https://qa.example.invalid');
 assert.match(m.html,/line-through/);assert.match(m.html,/↓/);assert.match(m.html,/Tu nueva cita/);assert.match(m.text,/Anterior:/);assert.match(m.text,/Actual:/);assert.match(m.html,/cita\.html\?codigo=/);
});
test('cancellation mail contains clearly cancelled booking, not a new slot',()=>{
 const m=renderAppointmentUpdate('cancelled',payload,'https://qa.example.invalid');
 assert.match(m.html,/Cita cancelada/);assert.doesNotMatch(m.html,/Tu nueva cita|line-through/);
});
test('source contracts: branch principal deep link, back navigation, refresh while recovery required',()=>{
 const owner=readFileSync(new URL('../app/js/owner.js',import.meta.url),'utf8');
 assert.match(owner,/qs\('proReturn'\)===state\.business\.id\?url\.replace/);
 assert.match(owner,/ui\.draft=ui\.draft\.id;ui\.screen='detail';ui\.back='agenda'/);
 assert.match(owner,/ui\.draft=d\.id;ui\.back='agenda';ui\.date=todayISO\(\)/);
 assert.doesNotMatch(owner,/ui\?\.screen!=='agenda' \|\| saving \|\| reloadRequired/);
 const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.wcol \{ flex:0 0 174px; width:174px; min-width:174px; max-width:174px/);
});
