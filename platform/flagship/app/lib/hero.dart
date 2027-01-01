import 'package:flutter/material.dart';

import 'ai_consultant.dart';
import 'content.dart' show productBySlug;
import 'i18n/locale_scope.dart';
import 'i18n/strings.dart';

const productSlugs = ['appforge','marketing','manager','testlab','trillionengine',
  'audit','observability','education','trillionos-security'];

class HeroPanel extends StatelessWidget {
  final VoidCallback onExplore, onBuild;
  final ValueChanged<String> onProduct;
  const HeroPanel({super.key, required this.onExplore, required this.onBuild,
    required this.onProduct});
  static const _gold = Color(0xffedbc57);

  Widget _copy(BuildContext context, bool compact) =>
      _copyFor(context, LocaleScope.stringsOf(context), compact);

  /// The hero copy for one language.
  ///
  /// English is passed in at each call site rather than duplicated in a
  /// translation file, so a missing Spanish line shows the English sentence
  /// instead of a blank. The brand identifier and the product names are not
  /// translated: they are identifiers, and translating them would make the page
  /// disagree with the catalogue.
  Widget _copyFor(BuildContext context, SiteStrings s, bool compact) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text('TRILLIONAI TECH / NEW ZEALAND',
        style: TextStyle(color:_gold,letterSpacing:2,fontWeight:FontWeight.bold)),
      const SizedBox(height:16),
      Text(s.hero('vision', 'Our vision for the future'),
        style:const TextStyle(color:Colors.white,fontSize:16,fontWeight:FontWeight.w600)),
      const SizedBox(height:6),
      Text('${s.hero('attention1', 'You describe your dream business.')}\n${s.hero('attention2', 'Our AI builds it, runs it and grows it.')}',
        style:TextStyle(color:_gold,fontSize:compact?22:27,fontWeight:FontWeight.w700)),
      const SizedBox(height:20),
      Semantics(header:true,child:Text('${s.hero('headline1', 'Any business.')}\n${s.hero('headline2', 'Every ambition.')}',
        style:TextStyle(color:Colors.white,fontSize:compact?34:52,
          height:1.06,fontWeight:FontWeight.w800))),
      Text(s.hero('headlineItalic', 'One intelligent ecosystem.'),style:TextStyle(color:Colors.white,fontSize:compact?29:43,
        height:1.12,fontFamily:'serif',fontStyle:FontStyle.italic)),
      const SizedBox(height:20),
      Text(s.hero('supporting', 'We’re developing tools to help you turn a business idea into a website, reach customers and manage everyday tasks.'),
        style:TextStyle(color:Color(0xffe3e7ed),fontSize:17,height:1.5)),
      const SizedBox(height:18),
      Text(s.hero('closing', 'From your first idea to a global enterprise.'),
        style:TextStyle(color:_gold,fontWeight:FontWeight.w700)),
      const SizedBox(height:18),
      Text(s.hero('preview', 'You can plan on this device or ask our AI about your project. No automatic build starts here.'),
        style:const TextStyle(color:Color(0xffe3e7ed),fontSize:15,height:1.4)),
      const SizedBox(height:16),
      Wrap(spacing:12,runSpacing:12,children:[
        FilledButton(onPressed:onBuild,
          style:FilledButton.styleFrom(backgroundColor:_gold,foregroundColor:const Color(0xff061121)),
          child:Text(s.hero('primaryCta', 'Build My Business'))),
        OutlinedButton(onPressed:onExplore,
          style:OutlinedButton.styleFrom(foregroundColor:Colors.white,side:const BorderSide(color:Colors.white70)),
          child:Text(s.hero('secondaryCta', 'Explore the Ecosystem'))),
        TextButton(
          key:const ValueKey('talk-to-ai'),
          onPressed:()=>showAIConsultant(context),
          style:TextButton.styleFrom(foregroundColor:_gold,minimumSize:const Size(0,48)),
          child:Text(s.isSpanish ? 'Hablar con nuestra IA' : 'Talk to Our AI'),
        ),
      ]),
    ],
  );

  String _stage(SiteStrings s, String slug) {
    final product = productBySlug(slug)!;
    return s.status(
      product.stage == 'planned' ? 'planned' : 'inDevelopment',
      product.stageLabel,
    );
  }

  Widget _network(BuildContext context) => LayoutBuilder(builder:(context,box) {
    final SiteStrings s = LocaleScope.stringsOf(context);
    final scale=MediaQuery.textScalerOf(context).scale(14);
    final columns=box.maxWidth>=320 && scale<=18?3:box.maxWidth>=225&&scale<=25?2:1;
    final width=(box.maxWidth-(columns-1)*8)/columns;
    const tiles = <(String,String,IconData)>[
      ('marketing','Marketing',Icons.campaign_outlined),
      ('manager','Manager',Icons.work_outline),
      ('testlab','TestLab',Icons.science_outlined),
      ('trillionos-security','Security',Icons.shield_outlined),
      ('','Ecosystem-Core',Icons.hub_outlined),
      ('trillionengine','TrillionEngine',Icons.sports_esports_outlined),
      ('audit','Audit',Icons.fact_check_outlined),
      ('observability','Observability',Icons.monitor_heart_outlined),
      ('education','Education',Icons.school_outlined),
    ];
    return Column(children:[
      Wrap(spacing:8,runSpacing:8,children:[
        for(final (slug,label,icon) in tiles)
          SizedBox(width:width,child:Material(
            color:slug.isEmpty?const Color(0xff705017):const Color(0xe6112942),
            borderRadius:BorderRadius.circular(14),
            child:InkWell(
              key:ValueKey('hero-tile-$slug'),
              borderRadius:BorderRadius.circular(14),
              onTap:slug.isEmpty?onExplore:()=>onProduct(slug),
              child:Container(
                constraints:const BoxConstraints(minHeight:96),
                padding:const EdgeInsets.symmetric(horizontal:8,vertical:12),
                decoration:BoxDecoration(border:Border.all(color:const Color(0x70edbc57)),borderRadius:BorderRadius.circular(14)),
                child:Column(mainAxisAlignment:MainAxisAlignment.center,children:[
                  if(slug.isEmpty) Image.asset('assets/brand/monogram.png',width:32,height:30,excludeFromSemantics:true)
                  else Icon(icon,color:_gold,size:23),
                  const SizedBox(height:8),
                  Text(label,textAlign:TextAlign.center,style:const TextStyle(color:Colors.white,fontWeight:FontWeight.w600)),
                  if(slug.isNotEmpty) Text(_stage(s, slug),
                    textAlign:TextAlign.center,style:const TextStyle(color:Color(0xffe3e7ed),fontSize:11)),
                ]),
              ),
            ),
          )),
      ]),
      const SizedBox(height:12),
      Material(color:const Color(0xe6112942),borderRadius:BorderRadius.circular(14),
        child:ListTile(key:const ValueKey('hero-tile-appforge'),
          onTap:()=>onProduct('appforge'),leading:const Icon(Icons.code,color:_gold),
          title:const Text('AppForge',style:TextStyle(color:Colors.white,fontWeight:FontWeight.bold)),
          subtitle:Column(
            mainAxisSize:MainAxisSize.min,
            crossAxisAlignment:CrossAxisAlignment.start,
            children:[
              Text(_stage(s, 'appforge'),style:const TextStyle(color:_gold)),
              Text(s.hero('appforgeTagline','Websites, apps and custom software'),style:const TextStyle(color:Color(0xffe3e7ed))),
            ],
          ),
          trailing:const Icon(Icons.arrow_forward,color:_gold))),
    ]);
  });

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius:BorderRadius.circular(18),
    child:Stack(children:[
      const Positioned.fill(child:ColoredBox(color:Color(0xff061121))),
      Positioned.fill(child:Image.asset('assets/brand/hero.jpg',fit:BoxFit.cover,
        alignment:Alignment.centerRight,excludeFromSemantics:true)),
      const Positioned.fill(child:DecoratedBox(decoration:BoxDecoration(
        gradient:LinearGradient(colors:[Color(0xf0061121),Color(0xb3061121)],
          begin:Alignment.centerLeft,end:Alignment.centerRight)))),
      Padding(padding:const EdgeInsets.all(24),child:LayoutBuilder(builder:(context,box) {
        final wide=box.maxWidth>=920 && MediaQuery.textScalerOf(context).scale(16)<=20;
        if(wide) return Row(crossAxisAlignment:CrossAxisAlignment.center,children:[
          Expanded(flex:5,child:_copy(context,false)),const SizedBox(width:32),
          Expanded(flex:4,child:_network(context)),
        ]);
        return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          _copy(context,true),const SizedBox(height:24),_network(context),
        ]);
      })),
    ]),
  );
}
