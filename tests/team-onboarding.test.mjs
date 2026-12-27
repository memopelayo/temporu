import test from 'node:test';
import assert from 'node:assert/strict';
import { onboardingDefaults,buildTeam,planFits,renderTeamFields } from '../app/js/team/onboarding.js';
import { createPayload } from '../app/js/data/map.js';
import { renderOwnerTeam } from '../app/js/team/owner-panel.js';
const base=onboardingDefaults();
const help={...base,management:'help',adminName:'Encargada',adminEmail:' OPERACION@example.invalid '};
test('owner administering and attending creates one explicitly linked profile',()=>{
 assert.deepEqual(buildTeam({...base,ownerAttends:true,ownerName:'  Dueño  '},[{name:''}]),{people:[{name:'Dueño',ownerProfile:true}],adminDraft:null});
});
test('owner not attending and professionals have no identity markers',()=>{
 assert.deepEqual(buildTeam(base,[{name:'Profesional'}]).people,[{name:'Profesional'}]);
});
test('optional administrator does not consume professional slot and owner attending is independent',()=>{
 const t=buildTeam({...help,ownerAttends:true,ownerName:'Dueño'},[{name:'Profesional'}],'owner@example.invalid');
 assert.equal(t.people.length,2);assert.equal(t.adminDraft.name,'Encargada');assert.equal(t.adminDraft.email,'operacion@example.invalid');assert.equal(t.people.filter(p=>p.ownerProfile).length,1);
 assert.equal(buildTeam(help,[{name:'Profesional'}]).people.length,1);
});
test('self management clears invitation, names and emails validated',()=>{
 assert.equal(buildTeam({...help,management:'self'},[{name:'A'}]).adminDraft,null);
 for(const d of [{...help,adminName:''},{...help,adminEmail:'x'},{...help,adminEmail:'owner@example.invalid'},{...base,ownerAttends:true}])assert.throws(()=>buildTeam(d,[{name:'A'}],'owner@example.invalid'));
 assert.throws(()=>buildTeam(base,[]));
});
test('plan limits, Solo incompatible with help, explicit selection',()=>{
 assert(planFits('solo',1,'self'));assert(!planFits('solo',1,'help'));assert(planFits('barberia',1,'help'));assert(planFits('barberia',4,'self'));assert(!planFits('barberia',5,'self'));assert(planFits('pro',12,'help'));assert(!planFits('pro',13,'self'));assert(!planFits(null,1,'self'));
});
test('three giro labels, no professional credentials, safe escaping',()=>{
 for(const role of ['Barbero','Estilista','Manicurista'])assert(renderTeamFields({...help,ownerAttends:true,ownerName:'<img>'},role,true).includes('Yo también atiendo clientes'));
 const html=renderTeamFields({...help,ownerAttends:true,ownerName:'<img>'},'Estilista',true);assert(!html.includes('<img>'));assert(!html.includes('password'));
 assert(!renderTeamFields(base,'Estilista',false).includes('team-admin-email'));
});
test('payload explicit owner identity marker and proposal only in new onboarding',()=>{
 const state={business:{},staff:[{name:'A',ownerProfile:true},{name:'B'}],teamOnboarding:{adminDraft:help}};
 const p=createPayload(state);assert(p.staff[0].ownerProfile);assert(!Object.hasOwn(p.staff[1],'ownerProfile'));assert.deepEqual(p.adminDraft,help);
 delete state.teamOnboarding;const old=createPayload(state);assert(!Object.hasOwn(old,'adminDraft'));assert(!Object.hasOwn(old.staff[0],'ownerProfile'));
});
test('owner proposal explicit confirmation and discard, no confirm for inactive plan',()=>{
 const draft={name:'<img>',email:'qa@example.invalid'};
 const html=renderOwnerTeam({onboardingDraft:draft,allowNew:true});assert(!html.includes('<img>'));assert(html.includes('data-ot-draft-confirm'));assert(html.includes('data-ot-draft-discard'));
 assert.match(renderOwnerTeam({onboardingDraft:draft,allowNew:false}),/data-ot-draft-confirm disabled/);
});

test('optional custom specialties persist; blank does not invent a profession',()=>{assert.deepEqual(buildTeam({...base,ownerAttends:true,ownerName:'A',ownerRole:'Colorista'},[{name:'B',role:'Diseñadora de uñas'},{name:'C'}]).people,[{name:'A',ownerProfile:true,role:'Colorista'},{name:'B',role:'Diseñadora de uñas'},{name:'C'}]);});
