const params=typeof location!=='undefined'?new URLSearchParams(location.search):null
const env=import.meta.env||{}

// Local test/recording mode: enabled by VITE_CHRISTMAS_DEMO=1 (.env.development)
// or ?christmas-demo in the URL. Never enabled in the static production build
// unless explicitly requested.
export const christmasDemo=env.VITE_CHRISTMAS_DEMO==='1'||params?.has('christmas-demo')===true
const asset=path=>(env.BASE_URL||'/')+path

export const christmasPhotos=christmasDemo?[
  {id:'christmas-1',name:'圣诞老人·雪夜木屋',url:asset('christmas/christmas-01-santa-snow-night.jpg'),ratio:1,default:true},
  {id:'christmas-2',name:'爱莎公主·冰雪凝望',url:asset('christmas/christmas-02-elsa-portrait.jpg'),ratio:0.7247,default:true},
  {id:'christmas-3',name:'拉布拉多警长·红底侦探',url:asset('christmas/christmas-03-labrador-detective.jpg'),ratio:1,default:true},
  {id:'christmas-4',name:'圣诞老人·月夜雪橇',url:asset('christmas/christmas-04-santa-sleigh-moon.jpg'),ratio:1,default:true},
  {id:'christmas-5',name:'爱莎公主·林间现身',url:asset('christmas/christmas-05-elsa-forest.jpg'),ratio:0.7,default:true},
  {id:'christmas-6',name:'拉布拉多警长·雪夜出警',url:asset('christmas/christmas-06-labrador-night-patrol.jpg'),ratio:1.3333,default:true},
  {id:'christmas-7',name:'圣诞老人·圣诞街灯',url:asset('christmas/christmas-07-santa-street.jpg'),ratio:1,default:true},
  {id:'christmas-8',name:'爱莎公主·冰雪宫殿',url:asset('christmas/christmas-08-elsa-ice-palace.jpg'),ratio:1.7778,default:true},
  {id:'christmas-9',name:'拉布拉多警长·黑底特写',url:asset('christmas/christmas-09-labrador-closeup.jpg'),ratio:0.8119,default:true},
  {id:'christmas-10',name:'圣诞老人·手捧礼物',url:asset('christmas/christmas-10-santa-gift.jpg'),ratio:0.6695,default:true},
  {id:'christmas-11',name:'爱莎公主·冰上起舞',url:asset('christmas/christmas-11-elsa-dancing.jpg'),ratio:1.7782,default:true},
  {id:'christmas-12',name:'拉布拉多警长·出警现场',url:asset('christmas/christmas-12-labrador-rescue.jpg'),ratio:1.7778,default:true},
  {id:'christmas-13',name:'圣诞老人·卡通招手',url:asset('christmas/christmas-13-santa-cartoon.jpg'),ratio:0.757,default:true},
  {id:'christmas-14',name:'爱莎公主·蓝调特写',url:asset('christmas/christmas-14-elsa-blue-portrait.jpg'),ratio:0.5625,default:true},
  {id:'christmas-15',name:'圣诞老人·卡通送礼',url:asset('christmas/christmas-15-santa-cartoon-gift.jpg'),ratio:0.6305,default:true},
  {id:'christmas-16',name:'爱莎公主·雪花魔法',url:asset('christmas/christmas-16-elsa-snowflake.jpg'),ratio:1,default:true},
]:[]

const demoTracks={
  'jingle-bells':{file:'audio/christmas-jingle-bells.mp3',title:'Jingle Bells · Kevin MacLeod'},
  'we-wish-you':{file:'audio/christmas-we-wish-you-merry-christmas.mp3',title:'We Wish You a Merry Christmas · Kevin MacLeod'},
  'silent-night':{file:'audio/christmas-silent-night.mp3',title:'Silent Night · Kevin MacLeod'},
}
const demoMusic=params?.get('music')
export const christmasTrack=christmasDemo?(()=>{
  const track=demoTracks[demoMusic]||demoTracks['jingle-bells']
  return {src:asset(track.file),title:track.title}
})():null
