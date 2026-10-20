import { normalizeScene } from '../../platform/xr/scene-schema.js';

export const BUSINESS_STARTER_SCENE = normalizeScene({
  id:'ai-business-launch-system',
  title:'Business Launch System',
  description:'A spatial map of the complete AI Business Starter Kit journey.',
  spawn:[0,1.6,10],
  background:'#06111e',
  objects:[
    {id:'customer',label:'Customer',description:'Define the first real person or business you want to help.',tutorContext:'Current station: Customer. Explain customer definition, first-customer focus and evidence from Module 1.',moduleIndex:0,position:[-6,1,-4],size:[2,2,2],color:'#28d7c5'},
    {id:'problem',label:'Problem',description:'Clarify the painful, specific problem worth solving.',tutorContext:'Current station: Problem. Explain problem definition and narrowing from Module 1.',moduleIndex:0,position:[-3,1,-4],size:[2,2,2],color:'#49a4ff'},
    {id:'evidence',label:'Evidence',description:'Collect real demand signals before building too much.',tutorContext:'Current station: Evidence. Explain demand evidence and validation from Module 2.',moduleIndex:1,position:[0,1,-4],size:[2,2,2],color:'#ffc857'},
    {id:'competitors',label:'Competitors',description:'Map alternatives and identify a useful opening.',tutorContext:'Current station: Competitors. Explain competitor mapping and differentiation from Module 3.',moduleIndex:2,position:[3,1,-4],size:[2,2,2],color:'#ff8d6b'},
    {id:'offer',label:'Offer',description:'Shape the smallest useful offer a real customer can buy.',tutorContext:'Current station: Offer. Explain smallest useful offer design from Module 3.',moduleIndex:2,position:[6,1,-4],size:[2,2,2],color:'#c78cff'},
    {id:'price',label:'Price',description:'Connect costs, contribution and a testable price.',tutorContext:'Current station: Price. Explain contribution, costs and pricing tests from Module 4.',moduleIndex:3,position:[6,1,0],size:[2,2,2],color:'#44d17a'},
    {id:'setup',label:'Setup',description:'Understand responsible NZ business setup and obligations.',tutorContext:'Current station: Setup. Explain the NZ responsibility and setup material from Module 5 without inventing legal or tax advice.',moduleIndex:4,position:[3,1,0],size:[2,2,2],color:'#7f9cff'},
    {id:'delivery',label:'Checkout & Delivery',description:'Connect the sales page, payment and delivery experience.',tutorContext:'Current station: Checkout & Delivery. Explain the sales, checkout and delivery system from Module 6.',moduleIndex:5,position:[0,1,0],size:[2,2,2],color:'#25f4ff'},
    {id:'metrics',label:'Launch & Metrics',description:'Launch, observe behavior and measure what actually happens.',tutorContext:'Current station: Launch & Metrics. Explain launch behavior and measurement from Module 7.',moduleIndex:6,position:[-3,1,0],size:[2,2,2],color:'#ff6f91'},
    {id:'plan30',label:'30-Day Plan',description:'Turn learning into a focused month of execution.',tutorContext:'Current station: 30-Day Plan. Explain the execution schedule and final validation loop from Module 8.',moduleIndex:7,position:[-6,1,0],size:[2,2,2],color:'#f6d365'},
  ],
});
