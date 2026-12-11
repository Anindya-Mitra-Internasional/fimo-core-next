import AccessNotice from '@/components/AccessNotice';
import {failureMessage} from '@/lib/request-error';
export default function Forbidden(){return <AccessNotice error={{status:403,message:failureMessage(403)}}/>;}
