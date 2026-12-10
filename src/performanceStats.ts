// Local session counters only. No account IDs, paths, URLs or message data.
let bootMs:number|null=null,batches=0,keys=0,cacheHits=0,prefetches=0;
export function recordStartup(ms:number){if(bootMs===null&&Number.isFinite(ms))bootMs=Math.max(0,Math.round(ms));}
export function recordMediaBatch(count:number){batches++;keys+=count;}
export function recordMediaHits(count:number){cacheHits+=count;}
export function recordPrefetch(count:number){prefetches+=count;}
export function performanceReport(){return ['Локальная диагностика текущего сеанса','Ожидание данных при запуске: '+(bootMs===null?'—':bootMs+' мс'),'Пакетов ссылок медиа: '+batches,'Файлов в запросах: '+keys,'Повторное использование ссылок: '+cacheHits,'Предзагружено изображений (попыток): '+prefetches,'Данные не отправляются на сервер.'].join('\n');}
