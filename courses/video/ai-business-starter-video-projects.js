import { normalizeMediaProject } from '../../platform/video/media-schema.js';

function make(id,title,accent,scenes){return normalizeMediaProject({id,title,brand:'TrillionAI Tech',scenes:scenes.map((scene,index)=>({id:`${id}-${index+1}`,duration:8,accent,...scene}))});}

export const STARTER_VIDEO_PROJECTS=[
  make('module-1','Module 1 · Define the Problem and First Customer','#25f4ff',[
    {title:'Start with a person, not a product',body:'Choose one reachable customer group and one meaningful problem.',bullets:['Avoid “everyone” as the customer','Describe the situation and buying trigger']},
    {title:'Separate problem from solution',body:'A strong problem statement still makes sense after you remove your product name.',bullets:['Current undesirable situation','Observable better outcome']},
    {title:'Make the cost visible',body:'Describe what the problem costs in time, money, risk, frustration or missed opportunity.'},
    {title:'Choose a reachable first market',body:'List at least 20 people, communities or businesses where the customer can actually be reached.'},
    {title:'Write the one-sentence test',body:'For this customer, this problem happens in this situation, and the desired outcome is clear.'},
    {title:'Your next move',body:'Finish with a customer/problem/outcome statement and a real prospect list before moving on.'},
  ]),
  make('module-2','Module 2 · Collect Real Demand Evidence','#ffc857',[
    {title:'Evidence beats enthusiasm',body:'Replace assumptions with direct, behavioural and commercial evidence.'},
    {title:'Ask about the last real event',body:'Past behaviour is stronger evidence than hypothetical “would you buy?” answers.'},
    {title:'Do not pitch during discovery',body:'Learn what happened, what they tried, what it cost and what they disliked.'},
    {title:'Separate observation from interpretation',body:'Record exact phrases and behaviour separately from what you think they mean.'},
    {title:'Score evidence by strength',body:'Move from assumption to indirect, direct, behavioural and commercial evidence.'},
    {title:'Your next move',body:'Complete five relevant interviews and an evidence table before designing more features.'},
  ]),
  make('module-3','Module 3 · Competitors and the Smallest Useful Offer','#c78cff',[
    {title:'Competition includes alternatives',body:'Manual work, spreadsheets, agencies, free tools and doing nothing can all compete with you.'},
    {title:'Research five real alternatives',body:'Record customer, promise, price model, strengths, complaints and limitations with sources.'},
    {title:'Find the useful opening',body:'Differentiate through speed, simplicity, specialisation, convenience, trust or delivery.'},
    {title:'Cut unnecessary scope',body:'Keep only what changes the customer’s meaningful outcome.'},
    {title:'Define the offer clearly',body:'State who it is for, the outcome, the mechanism, inclusions, exclusions and delivery boundary.'},
    {title:'Your next move',body:'Test the one-page offer with at least three target customers and record confusion or objections.'},
  ]),
  make('module-4','Module 4 · Costs, Contribution and a Testable Price','#44d17a',[
    {title:'Revenue is not the same as profit',body:'A sale can create revenue while variable costs and support still destroy the economics.'},
    {title:'Know the basic equation',body:'Contribution per sale equals selling price minus variable cost per sale.'},
    {title:'Separate fixed and variable costs',body:'List costs caused by each sale separately from costs that exist with zero sales.'},
    {title:'Test three price points',body:'Calculate contribution and break-even units at three credible candidate prices.'},
    {title:'Treat break-even as a model',body:'Break-even describes the economics under assumptions. It does not predict how many sales will occur.'},
    {title:'Your next move',body:'Choose one price to test and write what evidence would make you raise, lower or restructure it.'},
  ]),
  make('module-5','Module 5 · Set Up the Business Responsibly in New Zealand','#7f9cff',[
    {title:'Start with verified obligations',body:'Business structure, tax, consumer, privacy and marketing rules depend on your actual facts.'},
    {title:'Use official NZ sources',body:'Check Business.govt.nz, Companies Office, IRD, Consumer Protection and the Privacy Commissioner.'},
    {title:'Separate facts from advice',body:'Record what is verified and list unresolved questions that need an accountant, lawyer or regulator.'},
    {title:'Audit every sales claim',body:'Only promise what the product actually delivers and can substantiate.'},
    {title:'Map the data you collect',body:'Document what personal information you collect, why, where it is stored and who can access it.'},
    {title:'Your next move',body:'Create a before-first-sale compliance checklist with current official-source links.'},
  ]),
  make('module-6','Module 6 · Sales Page, Checkout and Delivery','#25f4ff',[
    {title:'A sale is a complete path',body:'The customer must understand the offer, pay securely and receive exactly what was promised.'},
    {title:'Make the sales page specific',body:'Explain the customer, problem, outcome, deliverables, limits, price and next action clearly.'},
    {title:'Keep card data with the payment provider',body:'Use a secure third-party checkout rather than storing payment-card details yourself.'},
    {title:'Test fulfilment',body:'Confirm the buyer receives the right course, download, email or access path after payment.'},
    {title:'Test failure paths too',body:'Check cancelled payments, incorrect links, delayed delivery and support recovery.'},
    {title:'Your next move',body:'Run a complete test transaction and verify the exact customer experience end to end.'},
  ]),
  make('module-7','Module 7 · Launch and Measure Real Behaviour','#ff6f91',[
    {title:'Launch to learn, not to prove yourself right',body:'The first launch is a controlled test of customer behaviour.'},
    {title:'Choose a small reachable audience',body:'Use the customer channels you identified instead of broadcasting everywhere.'},
    {title:'Track actions that matter',body:'Measure visits, conversations, checkout starts, purchases, delivery issues and useful objections.'},
    {title:'Separate traffic from conversion',body:'A weak result can come from the audience, the offer, the page, the price or the checkout path.'},
    {title:'Record feedback without rewriting history',body:'Keep the original hypothesis and compare it with what actually happened.'},
    {title:'Your next move',body:'Decide what evidence means continue, revise or stop before you spend more.'},
  ]),
  make('module-8','Module 8 · Build the 30-Day Execution Plan','#f6d365',[
    {title:'Turn the course into a calendar',body:'Convert the work into a focused month of evidence, building, testing and review.'},
    {title:'Week 1 · Customer and evidence',body:'Tighten the problem, speak with customers and strengthen the evidence log.'},
    {title:'Week 2 · Offer and economics',body:'Refine scope, competitor positioning, costs and the first price test.'},
    {title:'Week 3 · Sales and delivery system',body:'Complete the responsible setup, sales page, checkout and fulfilment path.'},
    {title:'Week 4 · Launch and decision',body:'Run the market test, measure behaviour and document what changed.'},
    {title:'Finish with a decision',body:'Use evidence to choose go, revise or stop. The process is controllable; market outcomes are not guaranteed.'},
  ]),
];
