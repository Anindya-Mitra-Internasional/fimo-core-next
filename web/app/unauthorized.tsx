import AccessNotice from '@/components/AccessNotice';
import {failureMessage} from '@/lib/request-error';
export default function Unauthorized(){return <AccessNotice error={{status:401,message:failureMessage(401)}}/>;}
