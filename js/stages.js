import { MAZE,center } from './maze.js';
export const STAGES=[{
  id:MAZE.id,name:'皮膚の傷',
  hint:'青い通路で追跡する細菌を減速させ、救援地点へ逃げ切ろう。',
  maze:MAZE,start:MAZE.start,source:MAZE.source,rescue:MAZE.rescue,rescueRadius:49,
  entries:[[11,221],[15,221],[19,221]].map(center),
  reinforcements:[
    {type:'neut',cap:28,curve:[[0,1],[10,2],[20,3],[45,4]]},
    {type:'macro',cap:13,curve:[[30,1],[60,2]]},
    {type:'helper',cap:4,curve:[[60,.2]]},
    {type:'plasma',cap:4,curve:[[90,.2]]}
  ],
  colonies:MAZE.colonies
}];