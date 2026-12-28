import {fallbackBookingPath} from './booking-routes.js?v=ee43d8176f';
const target=fallbackBookingPath(location.pathname);
if(target)location.replace(target);
