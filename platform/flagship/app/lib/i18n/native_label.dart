import 'package:flutter/material.dart';

Widget nativeLabel(String text, {required double size, required Color color,
    double? width, bool rtl = false}) =>
    SizedBox(width: width, child: Text(text, textScaler: TextScaler.noScaling, textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
        style: TextStyle(fontSize: size, color: color)));
