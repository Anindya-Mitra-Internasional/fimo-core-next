import PG from 'embedded-postgres';
import {mkdtempSync} from 'node:fs';
const pg=new PG({databaseDir:mkdtempSync('/tmp/booking-popup-pg-'),port:35457,user:'postgres',password:'local-test',persistent:false});
await pg.initialise();await pg.start();console.log('READY');setInterval(()=>{},60000);
