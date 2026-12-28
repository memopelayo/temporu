import {fallbackBookingPath} from './booking-routes.js?v=acc9f5347f';
const target=fallbackBookingPath(location.pathname);
if(target)location.replace(target);
