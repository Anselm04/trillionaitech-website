import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

import 'calendar_stub.dart'
    if (dart.library.js_interop) 'calendar_web.dart';
import 'contact_email.dart';
import 'content.dart' show publicEmail, purchaseSupportEmail;
import 'i18n/locale_scope.dart';
import 'main.dart' show endpoint, freshId;

/// Opening the dialog makes no request. Only this dialog owns the transcript.
Future<void> showAIConsultant(BuildContext context, {http.Client? client}) =>
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => AIConsultant(client: client),
    );

class AIConsultant extends StatefulWidget {
  const AIConsultant({super.key, this.client, this.emailOnly = false});
  final http.Client? client;
  final bool emailOnly;

  @override
  State<AIConsultant> createState() => _AIConsultantState();
}

typedef _Json = Map<String, dynamic>;

String _text(_Json data, String field) {
  final value = data[field];
  if (value is! String || value.trim().isEmpty) throw const FormatException();
  return value;
}

class _Slot {
  _Slot(_Json data)
      : id = _text(data, 'id'),
        start = DateTime.parse(_text(data, 'start')),
        end = DateTime.parse(_text(data, 'end')) {
    if (id.length > 64 || !RegExp(r'^[a-z0-9]+(?:-[a-z0-9]+)*$').hasMatch(id) ||
        !start.isUtc || !end.isUtc || !end.isAfter(start)) {
      throw const FormatException();
    }
  }

  final String id;
  final DateTime start, end;

  String get localTime {
    String two(int number) => number.toString().padLeft(2, '0');
    String format(DateTime instant) {
      final date = instant.toLocal();
      final offset = date.timeZoneOffset.inMinutes;
      final sign = offset < 0 ? '-' : '+';
      final zone = 'UTC$sign${two(offset.abs() ~/ 60)}:${two(offset.abs() % 60)}';
      return '${date.year}-${two(date.month)}-${two(date.day)} '
          '${two(date.hour)}:${two(date.minute)} ${date.timeZoneName} ($zone)';
    }
    return '${format(start)} – ${format(end)}';
  }
}

enum _View { chat, calendar, details, receipt }

class _AIConsultantState extends State<AIConsultant> {
  late final http.Client _client = widget.client ?? http.Client();
  final _message = TextEditingController();
  final _questionFocus = FocusNode(debugLabel: 'Consultant question');
  final _bookingFocus = FocusNode(debugLabel: 'Open consultation calendar');
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _scroll = ScrollController();
  final _turns = <({String question, String reply})>[];
  String? _context, _error, _questionError, _receipt, _ics, _copyFeedback;
  _Json? _pending;
  final _form = GlobalKey<FormState>();
  _View _view = _View.chat;
  List<_Slot> _slots = [];
  _Slot? _choice;
  String? _mode;
  bool _busy = false, _consent = false, _human = false;
  bool _es = false, _showCalendarText = false, _localConfirmation = false;
  bool _consultationEmail = false;

  bool get _emailOnly => widget.emailOnly || emailOnlyFor(Uri.base);

  String _t(String en, String es) => _es ? es : en;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _es = LocaleScope.stringsOf(context).isSpanish;
  }

  @override
  void dispose() {
    if (widget.client == null) _client.close();
    _message.dispose();
    _questionFocus.dispose();
    _bookingFocus.dispose();
    _name.dispose();
    _email.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _position({bool bottom = false}) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _scroll.hasClients) {
        _scroll.jumpTo(bottom ? _scroll.position.maxScrollExtent : 0);
      }
    });
  }

  Future<http.Response> _request(String path, [_Json? data]) {
    final uri = endpoint('consultation/$path');
    final request = data == null
        ? _client.get(uri)
        : _client.post(uri,
            headers: const {'Content-Type': 'application/json; charset=utf-8'},
            body: jsonEncode(data));
    return request.timeout(const Duration(seconds: 12));
  }

  _Json _read(http.Response response) {
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw const FormatException();
    }
    return jsonDecode(utf8.decode(response.bodyBytes)) as _Json;
  }

  Future<void> _send() async {
    final message = _message.text.trim();
    if (_busy) return;
    if (message.isEmpty || message.length > 800) {
      setState(() {
        _error = null;
        _questionError = message.isEmpty
            ? _t('Enter a question.', 'Escriba una pregunta.')
            : _t('Please shorten your question.', 'Acorte su pregunta.');
      });
      _questionFocus.requestFocus();
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _questionError = null;
    });
    try {
      final data = _read(await _request('chat', {
        'message': message,
        'locale': _es ? 'es' : 'en',
        if (_context != null) 'context': _context,
      }));
      if (!mounted) return;
      final action = _text(data, 'action');
      final reply = _text(data, 'reply');
      final token = data['context'] as String;
      if (!const ['book', 'none', 'human'].contains(action) ||
          !RegExp(r'^[a-z0-9_-]{0,64}$').hasMatch(token)) {
        throw const FormatException();
      }
      _message.clear();
      setState(() {
        _turns.add((question: message, reply: reply));
        _context = token.isEmpty ? null : token;
        _human = action == 'human';
        _consultationEmail = _emailOnly && action == 'book';
        _busy = false;
      });
      if (action == 'book' && !_emailOnly) {
        await _loadSlots();
      } else {
        _position(bottom: true);
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _t('Chat is unavailable. Try sending again or email us.',
            'El chat no está disponible. Vuelva a intentarlo o escríbanos.');
      });
      _position(bottom: true);
    }
  }

  Future<void> _loadSlots() async {
    if (_busy || _pending != null) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _view = _View.calendar;
      _busy = true;
      _error = null;
      _questionError = null;
      _mode = null;
      _choice = null;
      _consent = false;
      _slots = [];
    });
    _position();
    try {
      final data = _read(await _request('slots'));
      if (!mounted) return;
      final mode = _text(data, 'mode');
      final slots = (data['slots'] as List).map((s) => _Slot(s as _Json)).toList();
      if (mode != 'test' ||
          slots.map((s) => s.id).toSet().length != slots.length) {
        throw const FormatException();
      }
      setState(() {
        _mode = mode;
        _slots = slots;
        _busy = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _t('The calendar is unavailable. Try again or email us to ask about a time.',
            'El calendario no está disponible. Vuelva a intentarlo o consulte por correo.');
      });
    }
  }

  void _backToChat() {
    _name.clear();
    _email.clear();
    setState(() {
      _view = _View.chat;
      _error = null;
      _mode = null;
      _choice = null;
      _slots = [];
      _consent = false;
    });
    // The calendar replaces the chat controls. Restore focus once the booking
    // button is mounted again, without opening the phone's software keyboard.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _view != _View.chat) return;
      final target = _bookingFocus.context;
      if (target == null) return;
      _bookingFocus.requestFocus();
      Scrollable.ensureVisible(target, alignment: 0.5);
    });
  }

  Future<void> _book() async {
    final slot = _choice;
    if (_busy || slot == null || !_consent || _view != _View.details) return;
    if (!_form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // A lost response must be retried with the same ID and unchanged fields.
      _pending ??= {
        'slotId': slot.id,
        'requestId': freshId(),
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'consent': true,
      };
      final response = await _request('book', _pending!);
      if (!mounted) return;
      if (response.statusCode == 409) {
        setState(() {
          _view = _View.calendar;
          _error = _t('That time is no longer available. Refresh to choose another time.',
              'Ese horario ya no está disponible. Actualice para elegir otro.');
          _choice = null;
          _slots = [];
          _pending = null;
          _consent = false;
          _busy = false;
        });
        _position();
        return;
      }
      if (response.statusCode == 422 || response.statusCode == 400) {
        setState(() {
          _busy = false;
          _pending = null;
          _error = _t('Check the name and email before confirming again.',
              'Revise el nombre y el correo antes de volver a confirmar.');
        });
        return;
      }
      final data = _read(response);
      final confirmed = _Slot(data);
      final receipt = _text(data, 'receipt');
      final ics = _text(data, 'ics');
      final uuid = RegExp(
        r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
        caseSensitive: false,
      );
      if (confirmed.id != slot.id || confirmed.start != slot.start ||
          confirmed.end != slot.end || data['mode'] != _mode ||
          !uuid.hasMatch(receipt)) {
        throw const FormatException();
      }
      _name.clear();
      _email.clear();
      setState(() {
        _pending = null;
        _receipt = receipt;
        _ics = ics;
        _localConfirmation = data['confirmation'] == 'local';
        _view = _View.receipt;
        _busy = false;
      });
      _position();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _t('Booking unconfirmed. Retry here with the same details or email us to check before booking again.',
            'Reserva sin confirmar. Reinténtelo aquí con los mismos datos o consúltenos antes de volver a reservar.');
      });
      _position(bottom: true);
    }
  }

  Future<void> _copy(String text) async {
    try {
      await Clipboard.setData(ClipboardData(text: text));
      if (mounted) setState(() => _copyFeedback = _t('Copied.', 'Copiado.'));
    } catch (_) {
      if (mounted) {
        setState(() => _copyFeedback = _t('Unable to copy. Select the reference manually.',
            'No se pudo copiar. Seleccione la referencia manualmente.'));
      }
    }
  }

  Widget _status(String text) => Semantics(
        liveRegion: true,
        container: true,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Text(text),
        ),
      );

  List<Widget> _chat() => [
    Text(_t('Ask about a product, a service or a consultation. The website processes each message. Keep private details out of chat. Closing clears this conversation on your device.',
        'Pregunte por productos, servicios o consultas. El sitio procesa cada mensaje. Evite incluir datos privados. Al cerrar se borra esta conversación de su dispositivo.')),
    for (final turn in _turns) ...[
      const SizedBox(height: 12),
      Align(
        alignment: Alignment.centerRight,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.secondaryContainer,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Text(turn.question, style: TextStyle(
              color: Theme.of(context).colorScheme.onSecondaryContainer,
            )),
          ),
        ),
      ),
      _status(turn.reply),
    ],
    const SizedBox(height: 12),
    TextField(
      key: const ValueKey('ai-message'),
      controller: _message,
      focusNode: _questionFocus,
      enabled: !_busy,
      minLines: 1,
      maxLines: 4,
      maxLength: 800,
      textInputAction: TextInputAction.send,
      onChanged: (_) {
        if (_questionError != null) setState(() => _questionError = null);
      },
      onSubmitted: (_) => _send(),
      decoration: InputDecoration(
        border: const OutlineInputBorder(),
        labelText: _t('Your question', 'Su pregunta'),
        errorText: _questionError,
        errorMaxLines: 3,
      ),
    ),
    Wrap(spacing: 8, runSpacing: 6, children: [
      FilledButton(onPressed: _busy ? null : _send,
          child: Text(_t('Send message', 'Enviar mensaje'))),
      if (!_emailOnly)
        OutlinedButton(focusNode: _bookingFocus, onPressed: _busy ? null : _loadSlots,
            child: Text(_t('Book consultation', 'Reservar consulta'))),
      if (_emailOnly && !_consultationEmail && _context != 'order-help')
        OutlinedButton(
          onPressed: _busy ? null : () {
            setState(() => _consultationEmail = true);
            _position(bottom: true);
          },
          child: Text(_t('Request a consultation by email', 'Solicitar una consulta por correo')),
        ),
    ]),
    if (_consultationEmail) _status(_t(
        'Include your goal, time zone and preferred times. Your appointment is booked only after our team confirms it.',
        'Incluya su objetivo, zona horaria y horarios preferidos. La cita requiere confirmación del equipo.')),
    if (_human && !_consultationEmail) _status(_t('To speak with a person, email the team directly.',
        'Para hablar con una persona, escriba directamente al equipo.')),
  ];

  List<Widget> _calendar() => [
    if (_context == 'book' && _turns.isNotEmpty) _status(_turns.last.reply),
    if (_mode != null && _error == null)
      _status(_slots.isEmpty
          ? _t('No times are available. Try later or email us.',
              'No hay horarios disponibles. Inténtelo más tarde o escríbanos.')
          : _t('Choose a time in your local time zone.',
              'Elija un horario en su zona horaria local.')),
    for (final slot in _slots)
      Padding(
        padding: const EdgeInsets.only(top: 10),
        child: OutlinedButton(
          key: ValueKey('slot-${slot.id}'),
          onPressed: () {
            setState(() {
              _choice = slot;
              _view = _View.details;
              _consent = false;
            });
            _position();
          },
          child: Text(slot.localTime),
        ),
      ),
    if (!_busy && _slots.isEmpty)
      TextButton(onPressed: _loadSlots,
          child: Text(_t('Refresh times', 'Actualizar horarios'))),
  ];

  Widget _details() {
    final locked = _busy || _pending != null;
    return Form(
      key: _form,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(_choice!.localTime),
        TextButton(onPressed: locked ? null : _loadSlots,
            child: Text(_t('Change time', 'Cambiar horario'))),
        TextFormField(
          key: const ValueKey('booking-name'),
          controller: _name,
          readOnly: locked,
          maxLength: 80,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(labelText: _t('Name', 'Nombre')),
          validator: (value) {
            final name = (value ?? '').trim();
            if (name.isEmpty) return _t('Enter your name.', 'Escriba su nombre.');
            if (name.length > 80) return _t('Shorten the name.', 'Acorte el nombre.');
            return null;
          },
        ),
        Text(_t('Use visitor@example.invalid for testing.',
            'Use visitor@example.invalid para la prueba.')),
        TextFormField(
          key: const ValueKey('booking-email'),
          controller: _email,
          readOnly: locked,
          maxLength: 80,
          keyboardType: TextInputType.emailAddress,
          decoration: InputDecoration(
            labelText: _t('Email', 'Correo electrónico'),
            errorMaxLines: 3,
          ),
          validator: (value) {
            final email = (value ?? '').trim().toLowerCase();
            if (email.length <= 80 && email != 'team@example.invalid' &&
                RegExp(r'^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@example\.invalid$').hasMatch(email)) {
              return null;
            }
            return _t('Enter a test address such as visitor@example.invalid.',
                'Escriba una dirección de prueba como visitor@example.invalid.');
          },
        ),
        CheckboxListTile(
          key: const ValueKey('booking-consent'),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          value: _consent,
          onChanged: locked ? null : (value) => setState(() => _consent = value == true),
          title: Text(_t('I agree to the use of my name and email for this booking only.',
              'Acepto el uso de mi nombre y correo solo para esta reserva.')),
        ),
        FilledButton(
          key: const ValueKey('confirm-booking'),
          onPressed: _busy || !_consent ? null : _book,
          child: Text(_pending != null && !_busy
              ? _t('Retry confirmation', 'Reintentar confirmación')
              : _t('Confirm test booking', 'Confirmar reserva de prueba')),
        ),
      ]),
    );
  }

  List<Widget> _confirmation() => [
    _status(_t('Test booking recorded.', 'Reserva de prueba registrada.')),
    if (_localConfirmation)
      _status(_t('Confirmation saved to the test inbox. No email was sent externally.',
          'Confirmación guardada en la bandeja de prueba. No se envió ningún correo externo.')),
    Text(_choice!.localTime),
    const SizedBox(height: 12),
    Text(_t('Booking reference', 'Referencia de reserva')),
    // A read-only text field can hide its value from Flutter web semantics.
    // Keep the visible text selectable and expose the complete reference.
    Semantics(
      container: true,
      liveRegion: true,
      label: _receipt!,
      excludeSemantics: true,
      child: SelectionArea(child: Text(_receipt!)),
    ),
    Wrap(spacing: 8, children: [
      TextButton(onPressed: () => _copy(_receipt!),
          child: Text(_t('Copy reference', 'Copiar referencia'))),
      TextButton(
        onPressed: () {
          if (!downloadCalendar(_ics!)) {
            setState(() => _showCalendarText = true);
          }
        },
        child: Text(_t('Download calendar file (.ics)', 'Descargar archivo de calendario (.ics)')),
      ),
    ]),
    if (_copyFeedback != null) _status(_copyFeedback!),
    if (_showCalendarText) ...[
      _status(_t('Download unavailable. Copy this text into a .ics file.',
          'Descarga no disponible. Copie este texto en un archivo .ics.')),
      SelectableText(_ics!),
    ],
  ];

  @override
  Widget build(BuildContext context) {
    final booking = _view == _View.details && _busy;
    return PopScope(
      canPop: !booking,
      child: Dialog(
        insetPadding: const EdgeInsets.all(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 540),
          child: SingleChildScrollView(
            controller: _scroll,
            padding: const EdgeInsets.all(18),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(child: Semantics(header: true, child: Text(
                  _view == _View.chat
                      ? _t('Talk to Our AI', 'Hablar con nuestra IA')
                      : _t('Consultation', 'Consulta'),
                  style: Theme.of(context).textTheme.titleLarge,
                ))),
                IconButton(
                  tooltip: _t('Close', 'Cerrar'),
                  onPressed: booking ? null : () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close),
                ),
              ]),
              const SizedBox(height: 10),
              if (_mode == 'test') _status(_t('Test calendar. Use fictional details only. No real appointment will be made.',
                  'Calendario de prueba. Use solo datos ficticios. No se concertará una cita real.')),
              if (_view == _View.chat) ..._chat(),
              if (_view == _View.calendar) ..._calendar(),
              if (_view == _View.details) _details(),
              if (_view == _View.receipt) ..._confirmation(),
              if (_busy) _status(booking
                  ? _t('Confirming booking…', 'Confirmando reserva…')
                  : _view == _View.chat
                      ? _t('Waiting for an answer…', 'Esperando respuesta…')
                      : _t('Checking availability…', 'Consultando disponibilidad…')),
              if (_error != null) _status(_error!),
              if (_view != _View.chat && _view != _View.receipt &&
                  !_busy && _pending == null)
                TextButton(
                  onPressed: _backToChat,
                  child: Text(_t('Back to chat', 'Volver al chat')),
                ),
              const Divider(height: 24),
              ContactEmail(email: _view == _View.chat && !_consultationEmail && _context == 'order-help'
                  ? purchaseSupportEmail : publicEmail),
            ]),
          ),
        ),
      ),
    );
  }
}
