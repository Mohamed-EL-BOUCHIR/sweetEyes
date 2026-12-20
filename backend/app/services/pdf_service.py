from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Table, TableStyle
from functools import partial

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer
)

from app.schemas.document import DocumentSnapshot


def _text_paragraph(text: str, style) -> Paragraph:
    """Render plain text without interpreting user markup."""

    safe_text = escape(text)

    safe_text = safe_text.replace("\r\n", "\n")
    safe_text = safe_text.replace("\r", "\n")
    safe_text = safe_text.replace("\n", "<br/>")

    return Paragraph(safe_text, style)

def _build_styles():
    return {
        "doctor": ParagraphStyle(
            name="DoctorName",
            fontName="Helvetica-Bold",
            fontSize=14,
            leading=18,
            textColor=colors.HexColor("#0F766E")
        ),

        "title": ParagraphStyle(
            name="DocumentTitle",
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=15,
            alignment=TA_RIGHT,
            textColor=colors.HexColor("#1F2937")
        ),

        "body": ParagraphStyle(
            name="Body",
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#1F2937")
        ),

        "label": ParagraphStyle(
            name="SectionLabel",
            fontName="Helvetica-Bold",
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#0F766E")
        ),

        "right": ParagraphStyle(
            name="RightAligned",
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            alignment=TA_RIGHT,
            textColor=colors.HexColor("#64748B")
        )
    }
def _build_header(
    snapshot: DocumentSnapshot,
    styles,
    *,
    draft: bool = False
) -> Table:

    title = (
        "RAPPORT MÉDICAL"
        if snapshot.document_type == "report"
        else "ORDONNANCE"
    )

    issued_date = snapshot.issued_at.strftime("%d/%m/%Y")

    doctor_info = [
        _text_paragraph(
            snapshot.doctor.full_name,
            styles["doctor"]
        ),

        _text_paragraph(
            snapshot.doctor.specialty,
            styles["body"]
        )
    ]

    document_info = [
    _text_paragraph(
        title,
        styles["title"]
    )
    ]

    if draft:

        document_info.append(
            _text_paragraph(
                "BROUILLON - NON ÉMIS",
                styles["title"]
            )
        )

    else:

        document_info.extend([
            _text_paragraph(
                f"Réf : {snapshot.reference}",
                styles["right"]
            ),

            _text_paragraph(
                f"Émission : {issued_date}",
                styles["right"]
            )
        ])

    table = Table(
        [[doctor_info, document_info]],
        colWidths=[94 * mm, 70 * mm],
        hAlign="CENTER"
    )

    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),

        ("BOTTOMPADDING", (0, 0), (-1, -1), 12),

        ("LINEBELOW", (0, 0), (-1, -1),
         0.8, colors.HexColor("#0F766E"))
    ]))

    return table
def _build_patient_summary(
    snapshot: DocumentSnapshot,
    styles
) -> Table:

    exam_date = snapshot.analysis.analyzed_at.strftime(
        "%d/%m/%Y"
    )

    patient_info = [
        _text_paragraph(
            "PATIENT",
            styles["label"]
        ),

        _text_paragraph(
            f"Nom : {snapshot.patient.full_name}",
            styles["body"]
        ),

        _text_paragraph(
            f"CIN : {snapshot.patient.cin}",
            styles["body"]
        )
    ]

    analysis_info = [
        _text_paragraph(
            "EXAMEN VALIDÉ",
            styles["label"]
        ),

        _text_paragraph(
            f"Date : {exam_date}",
            styles["body"]
        ),

        _text_paragraph(
            f"Stade validé : {snapshot.analysis.validated_grade}",
            styles["body"]
        )
    ]

    table = Table(
        [[patient_info, analysis_info]],
        colWidths=[82 * mm, 82 * mm],
        hAlign="CENTER"
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1),
         colors.HexColor("#F4F6F7")),

        ("VALIGN", (0, 0), (-1, -1), "TOP"),

        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),

        ("GRID", (0, 0), (-1, -1),
         0.4, colors.HexColor("#D1D5DB"))
    ]))

    return table
def _draw_footer(
    canvas,
    document,
    *,
    draft: bool = False
):

    canvas.saveState()

    page_width, _ = A4

    canvas.setStrokeColor(
        colors.HexColor("#D1D5DB")
    )

    canvas.line(
        20 * mm,
        16 * mm,
        page_width - 20 * mm,
        16 * mm
    )

    canvas.setFont("Helvetica", 8)

    canvas.setFillColor(
        colors.HexColor("#64748B")
    )

    canvas.drawString(
        20 * mm,
        11 * mm,
        "Prototype universitaire - Aide à la décision médicale."
    )

    canvas.drawRightString(
        page_width - 20 * mm,
        11 * mm,
        f"Page {document.page}"
    )
    if draft:

        canvas.setFont("Helvetica-Bold", 8)

        canvas.drawString(
            20 * mm,
            7 * mm,
            "BROUILLON - NON ÉMIS"
        )
    canvas.restoreState()

def _build_prescription_table(
    snapshot: DocumentSnapshot,
    styles
) -> Table:

    item_style = ParagraphStyle(
        name="PrescriptionItem",
        parent=styles["body"],
        fontName="Helvetica-Bold"
    )

    rows = [
        [
            _text_paragraph("MÉDICAMENT / EXAMEN", styles["label"]),
            _text_paragraph("DOSAGE", styles["label"]),
            _text_paragraph("FRÉQUENCE", styles["label"]),
            _text_paragraph("DURÉE", styles["label"])
        ]
    ]

    for item in snapshot.items:

        item_content = [
            _text_paragraph(
                item.item_name,
                item_style
            )
        ]

        if item.instructions:
            item_content.append(
                _text_paragraph(
                    item.instructions,
                    styles["body"]
                )
            )

        rows.append([
            item_content,

            _text_paragraph(
                item.dosage or "—",
                styles["body"]
            ),

            _text_paragraph(
                item.frequency or "—",
                styles["body"]
            ),

            _text_paragraph(
                item.duration or "—",
                styles["body"]
            )
        ])

    table = Table(
        rows,
        colWidths=[
            76 * mm,
            28 * mm,
            32 * mm,
            28 * mm
        ],
        repeatRows=1,
        splitByRow=1,
        splitInRow=1,
        hAlign="CENTER"
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0),
         colors.HexColor("#F4F6F7")),

        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white,
            colors.HexColor("#F8FAFC")
        ]),

        ("VALIGN", (0, 0), (-1, -1), "TOP"),

        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),

        ("LINEBELOW", (0, 0), (-1, 0),
         0.8, colors.HexColor("#D1D5DB")),

        ("LINEBELOW", (0, -1), (-1, -1),
         0.5, colors.HexColor("#D1D5DB"))
    ]))

    return table

def _build_clinical_notes(
    snapshot: DocumentSnapshot,
    styles
) -> list:

    elements = []

    if snapshot.diagnosis_note:

        elements.extend([
            Spacer(1, 6 * mm),

            _text_paragraph(
                "OBSERVATIONS",
                styles["label"]
            ),

            _text_paragraph(
                snapshot.diagnosis_note,
                styles["body"]
            )
        ])

    if snapshot.recommendations:

        elements.extend([
            Spacer(1, 6 * mm),

            _text_paragraph(
                "RECOMMANDATIONS",
                styles["label"]
            ),

            _text_paragraph(
                snapshot.recommendations,
                styles["body"]
            )
        ])

    if snapshot.follow_up_date:

        follow_up = snapshot.follow_up_date.strftime(
            "%d/%m/%Y"
        )

        elements.extend([
            Spacer(1, 4 * mm),

            _text_paragraph(
                f"Prochain contrôle : {follow_up}",
                styles["body"]
            )
        ])

    return elements

def _build_scores_table(scores, styles) -> Table:

    headers = [
        _text_paragraph(
            f"Stade {grade}",
            styles["label"]
        )
        for grade in range(5)
    ]

    values = [
        _text_paragraph(
            f"{score:.2%}",
            styles["body"]
        )
        for score in scores
    ]

    table = Table(
        [headers, values],

        colWidths=[32.8 * mm] * 5,

        hAlign="CENTER"
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0),
         colors.HexColor("#F4F6F7")),

        ("GRID", (0, 0), (-1, -1),
         0.4, colors.HexColor("#D1D5DB")),

        ("VALIGN", (0, 0), (-1, -1), "TOP"),

        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8)
    ]))

    return table
def _build_report_content(
    snapshot: DocumentSnapshot,
    styles
) -> list:

    analysis = snapshot.analysis

    elements = [
        _text_paragraph(
            "RÉSULTAT DE L'ANALYSE IA",
            styles["label"]
        ),

        Spacer(1, 3 * mm),

        _text_paragraph(
            f"Stade prédit : {analysis.predicted_grade}",
            styles["body"]
        ),

        _text_paragraph(
            f"Confiance du modèle : {analysis.confidence:.2%}",
            styles["body"]
        ),

        _text_paragraph(
            f"Version du modèle : {analysis.model_version}",
            styles["body"]
        ),

        Spacer(1, 5 * mm)
    ]

    if analysis.scores is not None:

        elements.append(
            _text_paragraph(
                "SCORES DE CLASSIFICATION",
                styles["label"]
            )
        )

        elements.append(Spacer(1, 3 * mm))

        elements.append(
            _build_scores_table(
                analysis.scores,
                styles
            )
        )

    else:

        elements.append(
            _text_paragraph(
                "Scores détaillés indisponibles.",
                styles["body"]
            )
        )

    validated_at = analysis.validated_at.strftime(
        "%d/%m/%Y %H:%M %z"
    )

    elements.extend([
        Spacer(1, 8 * mm),

        _text_paragraph(
            "VALIDATION MÉDICALE",
            styles["label"]
        ),

        Spacer(1, 3 * mm),

        _text_paragraph(
            f"Stade retenu par le médecin : "
            f"{analysis.validated_grade}",
            styles["body"]
        ),

        _text_paragraph(
            f"Date de validation : {validated_at}",
            styles["body"]
        ),

        _text_paragraph(
            "Le stade médical retenu est celui validé "
            "par le médecin.",
            styles["body"]
        )
    ])

    return elements


def render_document_pdf(
    snapshot: DocumentSnapshot,
    *,
    draft: bool = False
) -> bytes:

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm
    )

    styles = _build_styles()

    elements = [
        _build_header(snapshot, styles, draft=draft),

        Spacer(1, 8 * mm),

        _build_patient_summary(snapshot, styles),

        Spacer(1, 8 * mm)
    ]
    if snapshot.document_type == "prescription":

        elements.append(
            _text_paragraph(
                "PRESCRIPTION",
                styles["label"]
            )
        )

        elements.append(Spacer(1, 3 * mm))

        elements.append(
            _build_prescription_table(snapshot, styles)
        )

        elements.extend(
            _build_clinical_notes(snapshot, styles)
        )
    elif snapshot.document_type == "report":

        elements.extend(
            _build_report_content(snapshot, styles)
        )

        elements.extend(
            _build_clinical_notes(snapshot, styles)
        )    

    footer = partial(
        _draw_footer,
        draft=draft
    )

    document.build(
        elements,
        onFirstPage=footer,
        onLaterPages=footer
    )

    return buffer.getvalue()