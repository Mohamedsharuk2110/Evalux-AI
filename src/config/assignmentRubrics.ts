export type EvaluatorRole = "AI" | "MENTOR";

export interface RubricCriterion {
  id: string;
  name: string;
  maxMarks: 20;
  evaluator: EvaluatorRole;
}

export interface AssignmentTypeSchema {
  id: string;
  title: string;
  criteria: RubricCriterion[];
}

export const ASSIGNMENT_RUBRICS_MASTER: Record<string, AssignmentTypeSchema> = {
  CASE_STUDY: {
    id: "CASE_STUDY",
    title: "Case Study Analysis",
    criteria: [
      { id: "crit_1", name: "Understanding of the Engineering Problem", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Analysis and Interpretation of the Case", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Solution Development and Critical Thinking", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Presentation and Technical Communication", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Report Quality and Timely Submission", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  MINI_PROJECT: {
    id: "MINI_PROJECT",
    title: "Mini Project",
    criteria: [
      { id: "crit_1", name: "Problem Identification & Methodology Planning", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Design, Modeling & Technical Implementation", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Innovation, Originality & Creativity", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Prototype Demonstration & Viva Voce", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Technical Documentation & Timely Submission", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  GROUP_DISCUSSION: {
    id: "GROUP_DISCUSSION",
    title: "Group Discussion (GD)",
    criteria: [
      { id: "crit_1", name: "Subject Knowledge & Conceptual Depth", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Critical Reasoning & Argument Formulation", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Active Listening & Team Collaboration", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_4", name: "Verbal Communication & Body Language", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Initiation, Moderation & Conclusion", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  SEMINAR: {
    id: "SEMINAR",
    title: "Seminar / Technical Presentation",
    criteria: [
      { id: "crit_1", name: "Technical Content & Domain Depth", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Technical Accuracy & Organization", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Visual Aids & Slide Quality", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Presentation Skills & Delivery", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Response to Questions & Time Management", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  POSTER: {
    id: "POSTER",
    title: "Poster Presentation",
    criteria: [
      { id: "crit_1", name: "Technical & Engineering Content", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Creative Design & Visual Hierarchy", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Clarity of Data, Graphs & Flowcharts", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Oral Explanation & Pitch Delivery", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Interaction & Response to Evaluator Queries", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  QUIZ: {
    id: "QUIZ",
    title: "Online / Offline Quiz",
    criteria: [
      { id: "crit_1", name: "Core Fundamental Knowledge", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_2", name: "Analytical & Calculation Accuracy", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_3", name: "Speed & Response Efficiency", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_4", name: "Problem-Solving Logic", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Overall Test Score / Completion", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  VIRTUAL_LAB: {
    id: "VIRTUAL_LAB",
    title: "Virtual Laboratory / Simulation",
    criteria: [
      { id: "crit_1", name: "Understanding Experimental Procedure & Objectives", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Simulation Execution & Parameter Tuning", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Result Analysis & Waveform / Graph Plotting", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Interpretation of Findings & Error Analysis", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Lab Record Quality & Timely Submission", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  PBL_GATE: {
    id: "PBL_GATE",
    title: "Problem-Based Learning (PBL) / GATE Question Solving",
    criteria: [
      { id: "crit_1", name: "Conceptual Understanding of Problem", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Analytical Approach & Step-by-Step Logic", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Formula Application & Numerical Accuracy", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Alternate Solution Exploration / Optimization", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Solution Documentation & Timely Submission", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  PEER_TEACHING: {
    id: "PEER_TEACHING",
    title: "Peer Teaching / Flipped Classroom",
    criteria: [
      { id: "crit_1", name: "Teaching Material Preparation & Coverage", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Subject Matter Expertise & Conceptual Clarity", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Pedagogical Effectiveness & Teaching Strategy", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Student Engagement & Interactive Delivery", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Doubt Clearance & Communication Skills", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  MODEL_PROTOTYPE: {
    id: "MODEL_PROTOTYPE",
    title: "Model Development / Prototype Design",
    criteria: [
      { id: "crit_1", name: "Design Concept & Requirement Specification", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Hardware / Software Component Integration", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Engineering Innovation & Practical Usability", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Working Demonstration & Performance Testing", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Project Report, CAD/Schematic & Submission", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  RESEARCH_REVIEW: {
    id: "RESEARCH_REVIEW",
    title: "Research Paper Review / Literature Survey",
    criteria: [
      { id: "crit_1", name: "Understanding of Research Article & Context", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Critical Evaluation of Methodology & Results", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Comparative Study & Research Gap Identification", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Synthesis, Review Report & Referencing Standard", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Presentation & Defense of Review Findings", maxMarks: 20, evaluator: "MENTOR" }
    ]
  },
  INDUSTRIAL_CASE_STUDY: {
    id: "INDUSTRIAL_CASE_STUDY",
    title: "Industrial Case Study / Field Visit Report",
    criteria: [
      { id: "crit_1", name: "Industrial Problem Identification & Observation", maxMarks: 20, evaluator: "AI" },
      { id: "crit_2", name: "Engineering Process Analysis & Technology Study", maxMarks: 20, evaluator: "AI" },
      { id: "crit_3", name: "Practical Solution / Process Improvement Proposal", maxMarks: 20, evaluator: "AI" },
      { id: "crit_4", name: "Industrial Report Documentation & Evidence", maxMarks: 20, evaluator: "MENTOR" },
      { id: "crit_5", name: "Viva Voce & Technical Discussion", maxMarks: 20, evaluator: "MENTOR" }
    ]
  }
};

/**
 * Resolves the appropriate AssignmentTypeSchema from activity_type, id or name string.
 * Defaults to CASE_STUDY if no direct match is found.
 */
export function getRubricSchemaForActivity(activityType?: string): AssignmentTypeSchema {
  if (!activityType) return ASSIGNMENT_RUBRICS_MASTER.CASE_STUDY;

  const normalized = activityType.trim().toUpperCase().replace(/[^A-Z0-9]/g, '_');

  // Exact ID key match
  if (ASSIGNMENT_RUBRICS_MASTER[normalized]) {
    return ASSIGNMENT_RUBRICS_MASTER[normalized];
  }

  // Check against keys or aliases
  for (const [key, schema] of Object.entries(ASSIGNMENT_RUBRICS_MASTER)) {
    if (key === normalized || schema.title.toUpperCase().includes(activityType.toUpperCase())) {
      return schema;
    }
  }

  // Specific substring heuristics
  if (normalized.includes('PROJECT')) return ASSIGNMENT_RUBRICS_MASTER.MINI_PROJECT;
  if (normalized.includes('DISCUSSION') || normalized.includes('GD')) return ASSIGNMENT_RUBRICS_MASTER.GROUP_DISCUSSION;
  if (normalized.includes('SEMINAR') || normalized.includes('PRESENTATION')) return ASSIGNMENT_RUBRICS_MASTER.SEMINAR;
  if (normalized.includes('POSTER')) return ASSIGNMENT_RUBRICS_MASTER.POSTER;
  if (normalized.includes('QUIZ')) return ASSIGNMENT_RUBRICS_MASTER.QUIZ;
  if (normalized.includes('LAB') || normalized.includes('SIMULATION')) return ASSIGNMENT_RUBRICS_MASTER.VIRTUAL_LAB;
  if (normalized.includes('PBL') || normalized.includes('GATE')) return ASSIGNMENT_RUBRICS_MASTER.PBL_GATE;
  if (normalized.includes('PEER') || normalized.includes('FLIPPED')) return ASSIGNMENT_RUBRICS_MASTER.PEER_TEACHING;
  if (normalized.includes('PROTOTYPE') || normalized.includes('MODEL')) return ASSIGNMENT_RUBRICS_MASTER.MODEL_PROTOTYPE;
  if (normalized.includes('RESEARCH') || normalized.includes('LITERATURE') || normalized.includes('REVIEW')) return ASSIGNMENT_RUBRICS_MASTER.RESEARCH_REVIEW;
  if (normalized.includes('INDUSTRIAL') || normalized.includes('FIELD')) return ASSIGNMENT_RUBRICS_MASTER.INDUSTRIAL_CASE_STUDY;

  return ASSIGNMENT_RUBRICS_MASTER.CASE_STUDY;
}
