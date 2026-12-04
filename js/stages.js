import { MAZE,center } from './maze.js';
export const STAGES=[{
  id:MAZE.id,name:'皮膚の傷',
  hint:'分岐と横道を使って逃げ、反撃では広場の裏側や行き止まりまで掃討。',
  maze:MAZE,start:center([15,11]),source:center([15,4]),rescue:center([15,215]),rescueRadius:49,
  entries:[[11,221],[15,221],[19,221]].map(center),
  reinforcements:[
    {type:'neut',cap:28,curve:[[0,1],[10,2],[20,3],[45,4]]},
    {type:'macro',cap:13,curve:[[30,1],[60,2]]},
    {type:'helper',cap:4,curve:[[60,.2]]},
    {type:'plasma',cap:4,curve:[[90,.2]]}
  ],
  colonies:[[11,59],[23,83],[8,124],[19,120],[20,163],[8,193],[13,164],[27,182]].map(center)
}];