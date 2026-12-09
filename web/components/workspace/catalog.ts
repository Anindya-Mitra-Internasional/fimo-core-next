export type CatalogCategory = "Operasional Transportasi" | "Pemantauan Armada" | "Layanan Korporat" | "Komunikasi";
export const APPLICATIONS = [
  { name: "Dashboard Ticketing", category: "Operasional Transportasi", description: "Akses dashboard ticketing dan transaksi TransJogja.", url: "https://jogja.trans.my.id/login", icon: "ticketing", iconUrl: "/workspace-icons/dashboard-ticketing.svg" },
  { name: "GPS App", category: "Operasional Transportasi", description: "Pantau lokasi dan pergerakan armada.", url: "https://gps.brtnusantara.com/", icon: "gps", iconUrl: "/workspace-icons/gps.svg" },
  { name: "FMS Mitradarat", category: "Operasional Transportasi", description: "Akses sistem FMS Mitradarat Kementerian Perhubungan.", url: "https://mitradarat-fms.dephub.go.id/auth", icon: "fms", iconUrl: "https://play-lh.googleusercontent.com/cHIRE6nWDIR1V32kn7mqoVpTENxU02ot9UUqXm5POU5pa4s_VpvolJ5KmjIO3y7n8Qqwzk7DdKpSTv-RZ1ggog" },
  { name: "CCTV Bus", category: "Pemantauan Armada", description: "Pantau kondisi bus melalui CCTV.", url: "https://vms.easygo-gps.co.id/", icon: "cctv" },
  { name: "Fuel Sensor & IoT Bus", category: "Pemantauan Armada", description: "Pantau sensor bahan bakar dan perangkat IoT bus.", url: "https://tms.easygo-gps.co.id/Login?ReturnUrl=%2FHome", icon: "easygo", iconUrl: "https://telto-telematis.id/assets/img/companies/easygo.png" },
  { name: "cPanel Mail", category: "Layanan Korporat", description: "Akses email PT-AMI", url: "https://anindya.co.id:2096/", icon: "mail", iconUrl: "/workspace-icons/cpanel.svg" },
  { name: "ERP", category: "Layanan Korporat", description: "Akses portal ERP PT AMI.", url: "https://ami.trans.my.id/", icon: "erp", iconUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR0oWpVgNcAKOqTKxbQJR82kSelaYqvmMdVk6nB0b8Kvg&s=10" },
  { name: "Cekat AI CRM", category: "Komunikasi", description: "Akses CRM Cekat untuk komunikasi pelanggan.", url: "https://chat.cekat.ai/login", icon: "cekat", iconUrl: "https://play-lh.googleusercontent.com/GxVWmdC3Pji75t5R5DeF1UYx18Yycnqeqna6_bOVOHyTOq6FQm47prCkZugFvnYrxh-K6F115RnW2yi_y4Y_bUE" },
] as const;

export const DOCUMENTS = [
  { slug: "peta-transum", title: "Peta Transum Jogja", category: "Informasi Transportasi", type: "PDF", description: "Peta jaringan Trans Jogja.", url: "https://2ab03f4b-06df-45c8-af95-8ca53782cbdf.usrfiles.com/ugd/2ab03f_7189fd71b52e44fcabe4374fff0945b2.pdf" },
  { slug: "template-pengalihan", title: "Template Pengalihan", category: "Template Operasional", type: "Google Drive", description: "Folder template pengalihan.", url: "https://drive.google.com/drive/folders/1mrTo5c1bAGZPFTEnyxEGix3CsoGelxGT" },
  { slug: "berkas-branding", title: "Berkas Administrasi Branding", category: "Administrasi Branding", type: "Google Drive", description: "Folder berkas administrasi branding.", url: "https://drive.google.com/drive/u/1/folders/1ONtzVSPlevAODoytIj6Ihmk4f9X7hBnR" },
  { slug: "data-bus", title: "Data Bus Trans Jogja", category: "Data Armada", type: "Google Sheets", description: "Spreadsheet data bus Trans Jogja.", url: "https://docs.google.com/spreadsheets/d/1GwNBEuDZxNkGBweZ7ZG9DoGbyB4tDQ2iIisPqRdzvfs/edit?gid=333595079#gid=333595079" },
] as const;
