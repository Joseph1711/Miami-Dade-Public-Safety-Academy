-- Migration 0003: Add Florida Department of Transportation (FDOT) and 17 missing certifications
-- Strictly zero aviation, aircraft, or ARFF content.

INSERT OR IGNORE INTO departments (
  id, code, slug, name, short_name, description,
  primary_color, secondary_color, accent_color,
  logo_url, seal_url, signatory_name, signatory_title, headquarters, established_year
) VALUES (
  'dept-fdot', 'FDOT', 'fdot',
  'Florida Department of Transportation', 'Transportation',
  'State transportation safety and roadway operations division covering highway operations, incident management, Road Ranger motorist assistance, bridge inspection, highway maintenance, and Traffic Management Center coordination.',
  '#003B71', '#1E293B', '#D97706',
  NULL, '/src/assets/images/emblem_mdpsa_1798320587371.jpg',
  'Dir. Marcus Vance', 'District VI Operations Director (Fictional)',
  'District VI Headquarters, Miami, FL', 1915
);

-- 17 Missing Certifications (NO duplicates of existing tracks, NO aviation)
INSERT OR IGNORE INTO certifications (
  id, code, abbreviation, name, description, department_id, is_community_wide,
  duration_hours, expiration_days, requirements, exam_requirements, issuing_authority, training_status
) VALUES
  -- MDSO / Miami-Dade Public Service (5 new)
  ('cert-mdso-bomb', 'MDSO-BOMB', 'BOMB_SQUAD', 'Bomb Squad',
   'Specialized hazardous device assessment, blast perimeter establishment, standoff safety protocols, and inter-agency scene stabilization.',
   'dept-mdso', 0, 120, 365,
   'Senior patrol standing, supervisor endorsement, and hazardous scene safety briefing.',
   'Hazardous device safety and perimeter exam (85% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDSO Special Operations', 'restricted'),
  ('cert-mdso-csi', 'MDSO-CSI', 'CSI', 'Crime Scene Investigation',
   'Systematic scene documentation, evidence photography, latent print awareness, packaging standards, and strict chain-of-custody logs.',
   'dept-mdso', 0, 64, 1095,
   'Completion of Evidence Handling modules and documentation lab briefing.',
   'Crime scene preservation and documentation exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDSO Forensics Bureau', 'open'),
  ('cert-mdso-fugitive', 'MDSO-FUG', 'FUGITIVE', 'Fugitive Unit',
   'Warrant verification, operational risk planning, perimeter containment, multi-agency coordination, and compliant apprehension reporting.',
   'dept-mdso', 0, 56, 730,
   'Active deputy standing and completion of Criminal Investigations prerequisites.',
   'Warrant operations and safety examination (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDSO Warrants Bureau', 'restricted'),
  ('cert-mdso-gang', 'MDSO-GANG', 'GANG', 'Gang Unit',
   'Intelligence documentation, trend analysis, community intervention liaison, and accurate case-file verification under constitutional guidelines.',
   'dept-mdso', 0, 48, 730,
   'Completion of Patrol Operations and Investigative Documentation briefings.',
   'Unit protocol and reporting accuracy exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDSO Specialized Patrol', 'open'),
  ('cert-mdso-narcotics', 'MDSO-NARC', 'NARCOTICS', 'Narcotics Unit',
   'Controlled-substance scene safety, property-room intake accuracy, surveillance planning fundamentals, and evidentiary reporting.',
   'dept-mdso', 0, 60, 730,
   'Active standing and supervisor nomination for specialized investigative track.',
   'Narcotics procedure and safety exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDSO Investigations Bureau', 'restricted'),

  -- FHP (1 new)
  ('cert-fhp-ci', 'FHP-CI', 'CRIMINAL_INTERDICTION', 'Criminal Interdiction',
   'Highway corridor safety stops, lawful roadside observation techniques, indicator documentation, and coordinated backup protocols.',
   'dept-fhp', 0, 48, 730,
   'Active trooper status and completion of Traffic Enforcement prerequisites.',
   'Highway interdiction and procedure exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FHP Troop E', 'open'),

  -- MDFRA (5 new)
  ('cert-mdfra-fils', 'MDFRA-FILS', 'FI LS', 'Fire Investigator / Logistics Support',
   'Supports fireground origin-and-cause teams with scene lighting, supply staging, evidence inventory tracking, and rehabilitation logistics.',
   'dept-mdfra', 0, 40, 730,
   'Completion of Firefighter Safety and Incident Command orientation.',
   'Logistics support and scene integrity exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDFRA Marshal Division', 'open'),
  ('cert-mdfra-fs', 'MDFRA-FS', 'FS', 'Fire Suppression',
   'Focused structural and brush fire suppression operations, nozzle mechanics, water-supply relay setup, and interior crew accountability.',
   'dept-mdfra', 0, 80, 730,
   'Active MDFRA recruit or Firefighter Certification standing.',
   'Fire suppression tactics and safety exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDFRA Fire Bureau', 'open'),
  ('cert-mdfra-hr', 'MDFRA-HR', 'HEAVY_RESCUE', 'Heavy Rescue',
   'Heavy vehicle extrication, hydraulic spreaders and cutters safety, load stabilization cribbing, and complex roadway entrapment coordination.',
   'dept-mdfra', 0, 72, 730,
   'Firefighter Certification and Technical Rescue prerequisite completion.',
   'Heavy rescue stabilization and extrication exam (85% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDFRA Rescue Bureau', 'open'),
  ('cert-mdfra-res', 'MDFRA-RES', 'RESCUE', 'Rescue Operations',
   'General emergency rescue response covering rapid patient access, triage coordination, packaging, and safe transport staging with EMS.',
   'dept-mdfra', 0, 48, 730,
   'Basic First Aid credential and active MDFRA membership.',
   'Rescue operations readiness examination (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDFRA Rescue Bureau', 'open'),
  ('cert-mdfra-usar', 'MDFRA-USAR', 'USAR', 'Urban Search & Rescue',
   'Structural collapse triage, shoring fundamentals, void-space search markings, canine team integration, and extended disaster logistics.',
   'dept-mdfra', 0, 96, 730,
   'Firefighter Certification, Heavy Rescue, and ICS familiarity.',
   'USAR structural safety and search marking exam (85% minimum passing score).',
   'Miami-Dade Public Safety Academy · MDFRA Special Operations', 'restricted'),

  -- FDOT — Florida Department of Transportation (6 new)
  ('cert-fdot-bi', 'FDOT-BI', 'BI', 'Bridge Inspection',
   'Visual roadway bridge assessments, structural wear documentation, traffic lane closure safety, and maintenance priority escalation reports.',
   'dept-fdot', 0, 40, 1095,
   'Enrolled FDOT personnel completing highway safety orientation.',
   'Bridge inspection standards and safety exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT District VI', 'open'),
  ('cert-fdot-hm', 'FDOT-HM', 'HM', 'Highway Maintenance',
   'Pavement repair work-zone safety, temporary traffic control setup, drainage clearing, guardrail inspection, and equipment visibility rules.',
   'dept-fdot', 0, 32, 730,
   'Basic roadway work-zone orientation.',
   'Highway maintenance safety exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT District VI', 'open'),
  ('cert-fdot-ho', 'FDOT-HO', 'HO', 'Highway Operations',
   'Corridor flow monitoring, detour activation procedures, severe weather readiness, and inter-agency coordination with law enforcement.',
   'dept-fdot', 0, 36, 730,
   'Completion of FDOT Operations Core briefing.',
   'Highway operations coordination exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT District VI', 'open'),
  ('cert-fdot-im', 'FDOT-IM', 'IM', 'Incident Management',
   'Traffic Incident Management (TIM) standards for rapid lane clearance, responder scene protection, staging, and multi-agency debriefing.',
   'dept-fdot', 0, 28, 730,
   'ICS familiarity and completion of TIM briefing modules.',
   'Traffic Incident Management exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT District VI', 'open'),
  ('cert-fdot-rr', 'FDOT-RR', 'RR', 'Road Ranger',
   'Motorist assistance patrol safety, disabled vehicle relocation support, flare and cone deployment, debris removal, and dispatch check-ins.',
   'dept-fdot', 0, 40, 730,
   'Valid driver standing and work-zone safety orientation.',
   'Road Ranger field safety exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT Service Patrol', 'open'),
  ('cert-fdot-tmc', 'FDOT-TMC', 'TMC', 'Traffic Management Center',
   'Control room traffic camera monitoring, dynamic message sign activation, CAD incident logging, and emergency dispatch liaison workflows.',
   'dept-fdot', 0, 48, 730,
   'Completion of TMC dispatch and communications orientation.',
   'TMC operations and logging exam (80% minimum passing score).',
   'Miami-Dade Public Safety Academy · FDOT District VI TMC', 'open');

-- Assign standard 3-tier ladder to all newly created certifications
INSERT OR IGNORE INTO certification_tiers (id, certification_id, name, tier_order, description, min_exam_score)
SELECT 'tier-' || id || '-1', id, 'Tier I – Basic', 1, 'Foundational operational qualification meeting baseline academy standards.', 80
FROM certifications
WHERE id IN (
  'cert-mdso-bomb','cert-mdso-csi','cert-mdso-fugitive','cert-mdso-gang','cert-mdso-narcotics',
  'cert-fhp-ci',
  'cert-mdfra-fils','cert-mdfra-fs','cert-mdfra-hr','cert-mdfra-res','cert-mdfra-usar',
  'cert-fdot-bi','cert-fdot-hm','cert-fdot-ho','cert-fdot-im','cert-fdot-rr','cert-fdot-tmc'
);

INSERT OR IGNORE INTO certification_tiers (id, certification_id, name, tier_order, description, min_exam_score)
SELECT 'tier-' || id || '-2', id, 'Tier II – Intermediate', 2, 'Expanded field proficiency with documented scenario evaluations.', 85
FROM certifications
WHERE id IN (
  'cert-mdso-bomb','cert-mdso-csi','cert-mdso-fugitive','cert-mdso-gang','cert-mdso-narcotics',
  'cert-fhp-ci',
  'cert-mdfra-fils','cert-mdfra-fs','cert-mdfra-hr','cert-mdfra-res','cert-mdfra-usar',
  'cert-fdot-bi','cert-fdot-hm','cert-fdot-ho','cert-fdot-im','cert-fdot-rr','cert-fdot-tmc'
);

INSERT OR IGNORE INTO certification_tiers (id, certification_id, name, tier_order, description, min_exam_score)
SELECT 'tier-' || id || '-3', id, 'Tier III – Senior Specialist', 3, 'Master-level institutional qualification authorized for mentorship and oversight.', 92
FROM certifications
WHERE id IN (
  'cert-mdso-bomb','cert-mdso-csi','cert-mdso-fugitive','cert-mdso-gang','cert-mdso-narcotics',
  'cert-fhp-ci',
  'cert-mdfra-fils','cert-mdfra-fs','cert-mdfra-hr','cert-mdfra-res','cert-mdfra-usar',
  'cert-fdot-bi','cert-fdot-hm','cert-fdot-ho','cert-fdot-im','cert-fdot-rr','cert-fdot-tmc'
);

-- Add a starter published FDOT course & exam so the new department has interactive coursework immediately
INSERT OR IGNORE INTO courses (id, title, code, description, department_id, certification_id, instructor_id, duration_hours, status) VALUES
  ('course-rr-fdot', 'Road Ranger Motorist Safety & Corridor Clearance', 'FDOT-RR-101',
   'Covers highway shoulder positioning, cone-taper setup, rapid debris clearance, and dispatch communication for FDOT Road Ranger units.',
   'dept-fdot', 'cert-fdot-rr', 'usr-inst-fhp', 40, 'published');

INSERT OR IGNORE INTO course_modules (id, course_id, title, description, sort_order) VALUES
  ('mod-rr-1', 'course-rr-fdot', 'Module 1: Work-Zone Safety & Protection', 'Safe blocking positions, lighting discipline, and high-visibility PPE.', 1);

INSERT OR IGNORE INTO lessons (id, module_id, title, content_markdown, duration_minutes, sort_order) VALUES
  ('les-rr-1', 'mod-rr-1', 'Temporary Lane Protection & Cones',
   'Always stage the Road Ranger service truck upstream from the disabled vehicle with directional arrows activated. Deploy reflective cones in a gradual taper to guide approaching motorists cleanly into adjacent travel lanes.', 25, 1);

INSERT OR IGNORE INTO examinations (id, course_id, title, instructions, passing_score, max_attempts, time_limit_minutes) VALUES
  ('exam-rr-fdot', 'course-rr-fdot', 'Road Ranger Field Safety Examination',
   'Complete all questions below. Passing score is 80%. Graded server-side.', 80, 3, 20);

INSERT OR IGNORE INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order) VALUES
  ('q-rr-1', 'exam-rr-fdot', 'multiple_choice',
   'Where should a Road Ranger truck be positioned when assisting a disabled vehicle on the highway shoulder?',
   '["Upstream behind the disabled vehicle with directional lights active","Downstream ahead of the disabled vehicle","Across two live travel lanes without cones","Off the scene"]',
   'Upstream behind the disabled vehicle with directional lights active', 50, 1),
  ('q-rr-2', 'exam-rr-fdot', 'true_false',
   'Reflective cones are placed in a gradual taper to alert approaching drivers before the work area.',
   '["True","False"]', 'True', 50, 2);

INSERT OR IGNORE INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details_json) VALUES
  ('log-04', NULL, 'system@mdpsa-roleplay.org', 'MIGRATION_0003_APPLIED', 'catalog', 'fdot-expansion', '{"department":"FDOT","added_certifications":17}');
