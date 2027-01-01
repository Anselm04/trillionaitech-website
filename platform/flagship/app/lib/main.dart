import 'dart:convert';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

void main() => runApp(MaterialApp(
  debugShowCheckedModeBanner: false,
  theme: ThemeData.dark().copyWith(
    colorScheme: const ColorScheme.dark(primary: Color(0xffedbc57)),
    scaffoldBackgroundColor: const Color(0xff061121),
  ),
  home: const Flagship(),
));

String freshId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final h = bytes.map((b) => b.toRadixString(16).padLeft(2,'0')).join();
  return [h.substring(0,8),h.substring(8,12),h.substring(12,16),
    h.substring(16,20),h.substring(20)].join('-');
}

Uri endpoint(String path) => Uri.base.resolve('/api/v1/$path');

class Flagship extends StatefulWidget {
  const Flagship({super.key});
  @override
  State<Flagship> createState() => _FlagshipState();
}

class _FlagshipState extends State<Flagship> {
  Future<Map<String,dynamic>> load() async {
    final result = await http.get(endpoint('catalogue')).timeout(const Duration(seconds:8));
    if (result.statusCode != 200) throw Exception('Catalogue unavailable');
    final data = jsonDecode(utf8.decode(result.bodyBytes)) as Map<String,dynamic>;
    if (data['version'] != 1 || data['products'] is! List ||
        data['products'].length != 9 || data['checkout'] != false) {
      throw const FormatException('Unexpected catalogue');
    }
    return data;
  }
  late Future<Map<String,dynamic>> response = load();
  final catalogue = GlobalKey();
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(child: SingleChildScrollView(child: Center(child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth:1200),
      child: Padding(padding: const EdgeInsets.all(24),child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children:[
          const BrandBar(),
          const SizedBox(height:56),
          Text('You describe your dream business. Our AI builds it, runs it and grows it.',
            style: TextStyle(fontSize:MediaQuery.sizeOf(context).width<700?35:58,
              fontWeight:FontWeight.w700,height:1.08)),
          const SizedBox(height:20),
          const Text('Any business. Every ambition. One intelligent ecosystem.'),
          const SizedBox(height:24),
          FilledButton(onPressed:(){
            final target = catalogue.currentContext;
            if(target!=null) Scrollable.ensureVisible(target,duration:const Duration(milliseconds:300));
          },child:const Text('Explore the Ecosystem')),
          const SizedBox(height:58),
          Text('Products in development',key:catalogue,style:Theme.of(context).textTheme.headlineSmall),
          const Text('Purchases are closed. No launch dates have been set.'),
          const SizedBox(height:20),
          FutureBuilder<Map<String,dynamic>>(future:response,builder:(context,snapshot){
            if(snapshot.hasError) return OutlinedButton(
              onPressed:()=>setState((){response=load();}),child:const Text('Retry loading products'));
            if(!snapshot.hasData) return const LinearProgressIndicator();
            final data=snapshot.requireData;
            return LayoutBuilder(builder:(context,box){
              final columns=box.maxWidth>=960?3:box.maxWidth>=640?2:1;
              final width=(box.maxWidth-16*(columns-1))/columns;
              return Wrap(spacing:16,runSpacing:16,children:[
                for(final item in data['products'] as List)
                  SizedBox(width:width,child:Card(color:const Color(0xff102239),margin:EdgeInsets.zero,
                    child:Padding(padding:const EdgeInsets.all(20),child:Column(
                      crossAxisAlignment:CrossAxisAlignment.start,children:[
                        ClipRRect(borderRadius:BorderRadius.circular(10),child:AspectRatio(
                          aspectRatio:1376/768,
                          child:Image.asset("assets/cards/${item['slug']}.jpg",
                            fit:BoxFit.cover,excludeFromSemantics:true,
                            errorBuilder:(_,__,___)=>const ColoredBox(color:Color(0xff061121))))),
                        const SizedBox(height:16),
                        Text(item['name'],style:Theme.of(context).textTheme.titleLarge),
                        const SizedBox(height:12),Text(item['tagline']),
                        const SizedBox(height:16),
                        Text(item['stage']=='planned'?'Planned':'In development',
                          style:TextStyle(color:Theme.of(context).colorScheme.primary)),
                        if(data['acceptingEnquiries']==true)
                          TextButton(onPressed:()=>showDialog<void>(context:context,
                            barrierDismissible:false,builder:(_)=>Enquiry(item['slug'],item['name'])),
                            child:const Text('Register interest')),
                      ])))),
              ]);
            });
          }),
          const SizedBox(height:48),
          const Text('© 2027 TrillionAI Tech. Made in New Zealand.'),
        ],
      )),
    )))),
  );
}

class BrandBar extends StatelessWidget {
  const BrandBar({super.key});
  @override
  Widget build(BuildContext context)=>LayoutBuilder(builder:(context,box){
    final wide=box.maxWidth>=976 && MediaQuery.textScalerOf(context).scale(16)<=20;
    return Wrap(alignment:WrapAlignment.spaceBetween,spacing:16,runSpacing:12,children:[
      const Text('TRILLIONAI TECH / NEW ZEALAND',
        style:TextStyle(letterSpacing:1.8,color:Color(0xffedbc57),fontWeight:FontWeight.w700)),
      if(wide) const Text('Create. Build. Manage. Automate. Market. Protect. Grow.'),
    ]);
  });
}

class Enquiry extends StatefulWidget {
  final String slug,name;
  const Enquiry(this.slug,this.name,{super.key});
  @override
  State<Enquiry> createState()=>_EnquiryState();
}

class _EnquiryState extends State<Enquiry> {
  final email=TextEditingController(),brief=TextEditingController();
  bool reply=false,busy=false;
  String? status, previous, id;
  @override
  void dispose(){email.dispose();brief.dispose();super.dispose();}
  Future<void> submit() async {
    if(busy || !reply) return;
    final values={'email':email.text.trim(),'brief':brief.text.trim(),
      'product':widget.slug,'reply':true,'marketing':false};
    final payload=jsonEncode(values);
    if(payload!=previous){previous=payload;id=freshId();}
    setState((){busy=true;status=null;});
    try {
      final result=await http.post(endpoint('enquiries'),
        headers:{'Content-Type':'application/json'},
        body:jsonEncode({...values,'requestId':id})).timeout(const Duration(seconds:12));
      if(!mounted)return;
      if(result.statusCode==202){
        final body=jsonDecode(result.body);
        if(body['status']=='recorded' && body['receipt'] is String){
          final messenger=ScaffoldMessenger.of(context);
          Navigator.of(context).pop();
          messenger.showSnackBar(SnackBar(content:Text('Enquiry recorded. Reference ${body["receipt"]}')));
          return;
        }
      }
      status=switch(result.statusCode){
        422=>'Check your email and enter at least 10 characters in your brief.',
        429=>'Request limit reached. Please wait before retrying.',
        _=>'Receipt unconfirmed. Retry without changing your details.',
      };
    }catch(_){status='Connection interrupted. Retry without changing your details.';}
    finally{if(mounted)setState((){busy=false;});}
  }
  @override
  Widget build(BuildContext context)=>AlertDialog(
    title:Text(widget.name),
    content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      const Text('Local testing only. Use fictional details. No email is sent.'),
      TextField(controller:email,enabled:!busy,maxLength:254,
        keyboardType:TextInputType.emailAddress,decoration:const InputDecoration(labelText:'Email')),
      TextField(controller:brief,enabled:!busy,maxLength:2000,maxLines:4,
        decoration:const InputDecoration(labelText:'What would you like to build?')),
      CheckboxListTile(value:reply,onChanged:busy?null:(v)=>setState((){reply=v??false;}),
        title:const Text('You may reply about this enquiry only.')),
      if(status!=null) Semantics(liveRegion:true,child:Text(status!)),
    ])),
    actions:[
      TextButton(onPressed:busy?null:()=>Navigator.pop(context),child:const Text('Cancel')),
      FilledButton(onPressed:reply&&!busy?submit:null,child:Text(busy?'Recording…':'Record enquiry')),
    ],
  );
}
