import {ic} from '../icons.js?v=9435651878';
// Approved fixed artwork; role is a display context, not an authorization check.
const professionalIcons=Object.freeze({barberia:'scissors',salon:'hair-dryer',unas:'role-nails'});
export function roleBadge(role,giro){
 if(role==='owner')return 'role-star';
 if(role==='admin')return 'sliders-horizontal';
 if(role==='professional'&&Object.hasOwn(professionalIcons,giro))return professionalIcons[giro];
 return null;
}
export function roleAvatar(role,giro=null,size=40){
 const px=Number.isInteger(size)&&size>=24&&size<=96?size:40,badge=roleBadge(role,giro);
 return '<span class="role-avatar" aria-hidden="true" style="--role-size:'+px+'px"><span class="role-person">'+ic('user',px*0.51)+'</span>'+(badge?'<span class="role-badge">'+ic(badge,px*0.292)+'</span>':'')+'</span>';
}
