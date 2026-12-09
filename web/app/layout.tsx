import { cookies } from 'next/headers';
import './globals.css';
export const metadata={title:'FIMO — Trans Jogja'};
export const viewport={themeColor:'#177245',viewportFit:'cover'};
export default async function Root({children}:{children:React.ReactNode}) {
  const theme=(await cookies()).get('oms-theme')?.value==='dark'?'dark':'light';
  return <html lang="id" data-theme={theme}><body>{children}</body></html>;
}
