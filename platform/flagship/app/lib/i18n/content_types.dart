// Shared value types for translated page content.
//
// These mirror the English classes in `content.dart` (Product, Service,
// Industry, PortfolioConcept) but hold only the strings that are translated.
// Anything structural — slugs, ordering, availability stage — stays in the
// English source of truth so a translation can never change what the site
// claims about a product.

/// Translated copy for one product.
class EsProductCopy {
  const EsProductCopy({
    required this.tagline,
    required this.summary,
    required this.capabilities,
    required this.useCase,
    required this.stageLabel,
  });

  /// The customer-facing promise, e.g. "Haga realidad sus ideas."
  final String tagline;

  /// What the product is intended to do.
  final String summary;

  /// Intended capabilities. Labelled as intended, never as shipped.
  final List<String> capabilities;

  /// One worked example of the product in use.
  final String useCase;

  /// Availability wording, kept in step with the catalogue.
  final String stageLabel;
}

/// Translated copy for one service.
class EsServiceCopy {
  const EsServiceCopy({
    required this.name,
    required this.summary,
    required this.includes,
    required this.moves,
  });

  final String name;
  final String summary;

  /// What a typical project includes.
  final List<String> includes;

  /// What changes the cost. No figures, ever.
  final List<String> moves;
}

/// Translated copy for one industry example.
class EsIndustryCopy {
  const EsIndustryCopy({required this.name, required this.detail});

  final String name;
  final String detail;
}

/// Translated copy for one portfolio design concept.
class EsConceptCopy {
  const EsConceptCopy({required this.name, required this.description});

  final String name;
  final String description;
}
