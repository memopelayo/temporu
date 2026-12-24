import {fallbackBookingPath} from './booking-routes.js';
const target=fallbackBookingPath(location.pathname);
if(target)location.replace(target);
