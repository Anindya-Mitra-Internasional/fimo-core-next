import PG from 'embedded-postgres';
const pg=new PG({databaseDir:'/tmp/fimo-recap-qa/pgdata',port:35432,user:'postgres',password:'local-test',persistent:false});
 await pg.start(); console.log('SYNTHETIC PG READY'); setInterval(()=>{},60000);
