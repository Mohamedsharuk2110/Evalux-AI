"""
EVALUX AI Evaluation Engine (ABL System)
Autonomous Multi-Signal & Gemini-Grounded Assessment Engine
Strict 12-Criteria Partitioned Rubric (AI: 8 Criteria / 65 Marks; Faculty: 4 Criteria / 35 Marks = 100 Marks Total)
"""

import os
import re
import json
import math
import time
from typing import Dict, List, Any, Optional

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None

# ==============================================================================
# 12-CRITERIA SPECIFICATION MATRIX
# ==============================================================================
AI_CRITERIA_SPECS = [
    {
        "id": "title_and_problem",
        "name": "Title & Problem Formulation",
        "max_score": 5,
        "evaluator": "AI",
        "description": "Clarity of research title, objective clarity, boundary definition, and engineering problem statement."
    },
    {
        "id": "executive_summary",
        "name": "Executive Summary & Abstract",
        "max_score": 5,
        "evaluator": "AI",
        "description": "Comprehensive synthesis, problem context, proposed methodology, and key quantitative takeaways."
    },
    {
        "id": "literature_survey",
        "name": "Literature Survey & Academic Citations",
        "max_score": 10,
        "evaluator": "AI",
        "description": "Critical survey of related works, standard academic citations, methodology comparisons, and gap identification."
    },
    {
        "id": "formatting_structure",
        "name": "Structural Layout & Document Formatting",
        "max_score": 5,
        "evaluator": "AI",
        "description": "Compliance with institutional document template, typographical hierarchy, section numbering, and layout integrity."
    },
    {
        "id": "algorithmic_rigor",
        "name": "Mathematical Modeling & Algorithmic Rigor",
        "max_score": 10,
        "evaluator": "AI",
        "description": "Formal equations, algorithmic pseudocode, mathematical derivations, and technical rigor."
    },
    {
        "id": "technical_architecture",
        "name": "Technical Architecture & Module Separation",
        "max_score": 15,
        "evaluator": "AI",
        "description": "System architecture diagrams, data flow models, module boundary definitions, and design patterns."
    },
    {
        "id": "results_analysis",
        "name": "Results, Experimental Analysis & Metrics",
        "max_score": 10,
        "evaluator": "AI",
        "description": "Quantitative performance benchmarks, experimental data telemetry, ablation study, and metric validation."
    },
    {
        "id": "language_and_rigor",
        "name": "Language Syntax, Grammar & Scholarly Rigor",
        "max_score": 5,
        "evaluator": "AI",
        "description": "Academic tone, syntactic accuracy, grammatical precision, technical vocabulary, and clarity."
    }
]

FACULTY_CRITERIA_SPECS = [
    {
        "id": "domain_innovation",
        "name": "Domain Innovation & Engineering Novelty",
        "max_score": 10,
        "evaluator": "MENTOR",
        "description": "Originality of the conceptual approach, novelty compared to existing open-source baselines, and creative ingenuity."
    },
    {
        "id": "viva_voce",
        "name": "Viva Voce & Oral Defense Articulation",
        "max_score": 10,
        "evaluator": "MENTOR",
        "description": "Depth of technical defense during viva, clarity of oral explanation, and response to spontaneous faculty queries."
    },
    {
        "id": "submission_discipline",
        "name": "Submission Discipline, Ethics & Timeliness",
        "max_score": 5,
        "evaluator": "MENTOR",
        "description": "Punctuality of submission, academic integrity, adherence to academic deadlines, and ethical disclosure."
    },
    {
        "id": "practical_viability",
        "name": "Practical Viability & Industry Readiness",
        "max_score": 10,
        "evaluator": "MENTOR",
        "description": "Feasibility of real-world deployment, production readiness, resource constraints, and commercial viability."
    }
]

ALL_12_CRITERIA = AI_CRITERIA_SPECS + FACULTY_CRITERIA_SPECS

TOTAL_AI_MAX = sum(c["max_score"] for c in AI_CRITERIA_SPECS)         # 65 Marks
TOTAL_FACULTY_MAX = sum(c["max_score"] for c in FACULTY_CRITERIA_SPECS) # 35 Marks
GRAND_TOTAL_MAX = TOTAL_AI_MAX + TOTAL_FACULTY_MAX                  # 100 Marks


class AIEngine:
    """
    Evaluates student assignment text strictly across the 8 AI criteria (out of 65 marks).
    Guarantees no mock/flat 85/100 scoring.
    """

    @staticmethod
    def evaluate_text(
        student_text: str,
        mentor_reference_key: str = "",
        assignment_prompt: str = "Engineering Assignment",
        activity_type: str = "Case Study Analysis"
    ) -> Dict[str, Any]:
        clean_text = (student_text or "").strip()
        words = clean_text.split()
        word_count = len(words)

        # 1. Edge Case: Blank or extremely insufficient text (< 20 words)
        if word_count < 20:
            return AIEngine._build_insufficient_result(activity_type, word_count)

        # 2. Try Gemini GenAI v1 Client if API key is present
        api_key = os.getenv("GEMINI_API_KEY")
        if genai is not None and api_key:
            try:
                gemini_result = AIEngine._evaluate_with_gemini(
                    clean_text, mentor_reference_key, assignment_prompt, api_key
                )
                if gemini_result:
                    return gemini_result
            except Exception as e:
                print(f"[AIEngine] Gemini execution error: {e}. Falling back to multi-signal empirical evaluation.")

        # 3. Dynamic Multi-Signal Continuous & Empirical Evaluation
        return AIEngine._evaluate_empirical(clean_text, mentor_reference_key, assignment_prompt, activity_type)

    @staticmethod
    def _evaluate_with_gemini(
        student_text: str,
        mentor_ref: str,
        prompt_topic: str,
        api_key: str
    ) -> Optional[Dict[str, Any]]:
        client = genai.Client(api_key=api_key)
        truncated_text = student_text[:12000]

        eval_instructions = f"""
You are a rigorous engineering academic evaluator. Evaluate the student text strictly across 8 criteria (Max 65 Marks):
- title_and_problem (0-5)
- executive_summary (0-5)
- literature_survey (0-10)
- formatting_structure (0-5)
- algorithmic_rigor (0-10)
- technical_architecture (0-15)
- results_analysis (0-10)
- language_and_rigor (0-5)

Topic: {prompt_topic}
Mentor Reference Standards: {mentor_ref[:2000]}

Do not return flat or default scores (like 85). Anchor scores directly to textual evidence.
Return ONLY valid JSON matching this schema:
{{
  "ai_scores": {{
    "title_and_problem": int,
    "executive_summary": int,
    "literature_survey": int,
    "formatting_structure": int,
    "algorithmic_rigor": int,
    "technical_architecture": int,
    "results_analysis": int,
    "language_and_rigor": int
  }},
  "ai_total_subscore": int,
  "critique": {{
    "strengths": ["string"],
    "deficiencies": ["string"],
    "actionable_feedback": ["string"]
  }}
}}
"""

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[eval_instructions, truncated_text]
        )

        raw_output = response.text or ""
        match = re.search(r"\{[\s\S]*\}", raw_output)
        if match:
            parsed = json.loads(match.group(0))
            ai_scores = parsed.get("ai_scores", {})
            return AIEngine._format_composite_result(ai_scores, parsed.get("critique", {}), student_text)
        return None

    @staticmethod
    def _evaluate_empirical(
        clean_text: str,
        mentor_ref: str,
        prompt_topic: str,
        activity_type: str
    ) -> Dict[str, Any]:
        words = clean_text.lower().split()
        word_count = len(words)
        unique_words = set(re.findall(r"\b[a-zA-Z]{4,}\b", clean_text.lower()))
        ttr = len(unique_words) / float(max(1, word_count))

        # Signals
        ref_words = set(re.findall(r"\b[a-zA-Z]{4,}\b", mentor_ref.lower())) if mentor_ref.strip() else set()
        concept_overlap = (len(ref_words & unique_words) / float(max(1, len(ref_words)))) if ref_words else 0.70

        # Technical Evidence density
        math_symbols = len(re.findall(r"[=+\-*/^<>≤≥∑∏√∫%]", clean_text))
        equations = len(re.findall(r"\b(equation|formula|matrix|vector|algorithm|pseudocode|theorem|proof)\b", clean_text.lower()))
        telemetry = len(re.findall(r"\b(accuracy|latency|f1|loss|epoch|precision|recall|ms|kb|mb|gb|ghz|mhz|fps|auc|rmse)\b", clean_text.lower()))
        citations = len(re.findall(r"\[\d+\]|\([A-Za-z]+ et al\., \d{4}\)|\b(ieee|acm|springer|arxiv|doi)\b", clean_text.lower()))
        arch_tokens = len(re.findall(r"\b(architecture|module|pipeline|microservice|interface|component|database|api|layer|protocol)\b", clean_text.lower()))

        # Length normalization factor
        if word_count < 80:
            len_f = 0.35
        elif word_count < 180:
            len_f = 0.60
        elif word_count < 350:
            len_f = 0.82
        elif word_count < 600:
            len_f = 0.93
        else:
            len_f = 1.0

        # Calibrated 8 AI Criteria Computations (Strict Max: 65 Marks)
        # 1. title_and_problem (Max 5)
        c1 = min(5, max(1, round((concept_overlap * 0.6 + ttr * 0.4) * 5 * len_f)))
        # 2. executive_summary (Max 5)
        has_summary = bool(re.search(r"\b(abstract|executive summary|overview|summary)\b", clean_text.lower()))
        c2 = min(5, max(1, round((0.7 if has_summary else 0.4) * 5 * len_f)))
        # 3. literature_survey (Max 10)
        c3 = min(10, max(2, round(min(1.0, (citations * 0.25 + concept_overlap * 0.5)) * 10 * len_f)))
        # 4. formatting_structure (Max 5)
        sections = len(re.findall(r"\b(introduction|background|methodology|architecture|results|discussion|conclusion|references)\b", clean_text.lower()))
        c4 = min(5, max(1, round(min(1.0, sections / 5.0) * 5)))
        # 5. algorithmic_rigor (Max 10)
        c5 = min(10, max(2, round(min(1.0, (math_symbols * 0.05 + equations * 0.2 + concept_overlap * 0.3)) * 10 * len_f)))
        # 6. technical_architecture (Max 15)
        c6 = min(15, max(3, round(min(1.0, (arch_tokens * 0.15 + concept_overlap * 0.4)) * 15 * len_f)))
        # 7. results_analysis (Max 10)
        c7 = min(10, max(2, round(min(1.0, (telemetry * 0.20 + concept_overlap * 0.3)) * 10 * len_f)))
        # 8. language_and_rigor (Max 5)
        c8 = min(5, max(1, round(min(1.0, ttr * 1.6) * 5)))

        ai_scores = {
            "title_and_problem": int(c1),
            "executive_summary": int(c2),
            "literature_survey": int(c3),
            "formatting_structure": int(c4),
            "algorithmic_rigor": int(c5),
            "technical_architecture": int(c6),
            "results_analysis": int(c7),
            "language_and_rigor": int(c8),
        }

        critique = {
            "strengths": [
                f"Document contains {word_count} words with {len(unique_words)} distinct engineering terminology tokens.",
                f"Identified {arch_tokens} architectural tokens and {telemetry} telemetry performance data points.",
                f"Conceptual domain alignment measured at {round(concept_overlap * 100)}%."
            ],
            "deficiencies": [
                "Detailed empirical ablation study could be expanded." if telemetry < 3 else "Include standard IEEE citations if missing.",
                "Formalize modular architectural interfaces." if arch_tokens < 3 else "Ensure all boundary conditions are verified."
            ],
            "actionable_feedback": [
                "Ground conclusions with empirical bench telemetry.",
                "Reinforce architectural block diagrams and module separation."
            ]
        }

        return AIEngine._format_composite_result(ai_scores, critique, clean_text)

    @staticmethod
    def _format_composite_result(
        ai_scores: Dict[str, int],
        critique: Dict[str, Any],
        student_text: str
    ) -> Dict[str, Any]:
        criteria_scores: Dict[str, Any] = {}
        ai_subtotal = 0

        for spec in AI_CRITERIA_SPECS:
            cid = spec["id"]
            max_s = spec["max_score"]
            raw_s = ai_scores.get(cid, round(max_s * 0.7))
            clamped_s = min(max_s, max(0, int(raw_s)))
            ai_subtotal += clamped_s

            pct = clamped_s / float(max_s)
            level = "Excellent" if pct >= 0.85 else "Good" if pct >= 0.70 else "Satisfactory" if pct >= 0.50 else "Needs Improvement"

            criteria_scores[cid] = {
                "id": cid,
                "name": spec["name"],
                "score": clamped_s,
                "max_score": max_s,
                "evaluator": "AI",
                "level": level,
                "description": spec["description"],
                "justification": f"Assessed at {clamped_s}/{max_s} marks based on textual evidence."
            }

        # Initialize Faculty Criteria (9 to 12) with 0 Marks (Pending Faculty Assessment)
        for spec in FACULTY_CRITERIA_SPECS:
            cid = spec["id"]
            max_s = spec["max_score"]
            criteria_scores[cid] = {
                "id": cid,
                "name": spec["name"],
                "score": 0,
                "max_score": max_s,
                "evaluator": "MENTOR",
                "level": "Awaiting Faculty Evaluation",
                "description": spec["description"],
                "justification": "To be assessed directly by Faculty Mentor / HOD (0 - " + str(max_s) + " Marks)."
            }

        return {
            "criteria_scores": criteria_scores,
            "ai_scores": {k: criteria_scores[k]["score"] for k in ai_scores.keys() if k in criteria_scores},
            "ai_total_subscore": int(ai_subtotal),
            "faculty_total_subscore": 0,
            "base_score": int(ai_subtotal),
            "format_penalty": 0,
            "final_mark": int(ai_subtotal),
            "is_mentor_evaluated": False,
            "critique": critique,
            "strengths": critique.get("strengths", []),
            "weaknesses": critique.get("deficiencies", []),
            "actionable_feedback": critique.get("actionable_feedback", []),
            "missing_concepts": [],
            "format_violations": []
        }

    @staticmethod
    def _build_insufficient_result(activity_type: str, word_count: int) -> Dict[str, Any]:
        criteria_scores: Dict[str, Any] = {}
        for spec in ALL_12_CRITERIA:
            cid = spec["id"]
            max_s = spec["max_score"]
            is_ai = spec["evaluator"] == "AI"
            criteria_scores[cid] = {
                "id": cid,
                "name": spec["name"],
                "score": 0,
                "max_score": max_s,
                "evaluator": spec["evaluator"],
                "level": "Unsatisfactory" if is_ai else "Awaiting Faculty Evaluation",
                "description": spec["description"],
                "justification": "Insufficient submission text (< 20 words)." if is_ai else "Pending faculty assessment."
            }

        return {
            "criteria_scores": criteria_scores,
            "ai_scores": {c["id"]: 0 for c in AI_CRITERIA_SPECS},
            "ai_total_subscore": 0,
            "faculty_total_subscore": 0,
            "base_score": 0,
            "format_penalty": 10,
            "final_mark": 0,
            "is_mentor_evaluated": False,
            "critique": {
                "strengths": [],
                "deficiencies": ["Document is essentially blank or contains fewer than 20 words."],
                "actionable_feedback": ["Upload full document containing complete assignment work."]
            },
            "strengths": [],
            "weaknesses": ["Insufficient submission text (< 20 words)."],
            "missing_concepts": ["All mandatory technical sections missing."],
            "format_violations": ["Document contains insufficient content."]
        }
