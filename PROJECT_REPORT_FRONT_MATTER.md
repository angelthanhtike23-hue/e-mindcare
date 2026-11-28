# eMindCare — Front Matter and Introductory Chapters

**Project title:** eMindCare — A Secure Full-Stack Mental Health Support Platform

**Submitted by:** _______________________
**Student ID:** _______________________
**Programme / Course:** _______________________
**Supervisor:** _______________________
**Institution:** _______________________
**Date:** _______________________

---

## Abstract

Mental health conditions affect a large proportion of the global population, yet access to
timely, affordable and trustworthy care remains uneven. Barriers include the fragmentation of
services, the difficulty of verifying practitioners, the stigma associated with help-seeking,
and the absence of a single environment in which a person can move from discovery to treatment
and self-monitoring. Digital mental health platforms can reduce these barriers, but many
existing systems are either too clinical for everyday users, too general to support verified
care, or too dependent on costly third-party services.

This project presents **eMindCare**, a secure, full-stack mental health support platform that
brings the complete care journey into one role-aware application. Patients can search a
directory of administrator-verified professionals, request and manage appointments, join
peer-to-peer video or audio sessions, exchange private messages, complete GAD-7 and PHQ-9 style
self-assessments, and read curated wellbeing resources. Professionals manage their profile,
availability and appointment lifecycle, while administrators verify credentials, moderate
accounts and monitor platform activity through an audit trail.

The system is implemented as a three-tier architecture: a React 19 single-page application, a
Node.js/Express 5 REST API with Socket.IO for real-time events and WebRTC signalling, and a
MySQL 8 relational database. Security is addressed through JSON Web Token authentication,
bcrypt password hashing, role-based access control, Helmet security headers, a restricted CORS
allow-list and parameterised SQL. The result is a reproducible, deployable platform that
demonstrates how modern web technologies can be combined to deliver accessible, private and
well-governed mental health support.

**Keywords:** mental health, e-mental health, telehealth, full-stack web application, React,
Node.js, Express, MySQL, Socket.IO, WebRTC, JWT, role-based access control.

---

## 1. Introduction

### 1.1 Background

Mental health is a fundamental component of overall wellbeing and a major determinant of
quality of life, social participation and economic productivity. The World Health Organization
reports that mental disorders remain among the leading causes of disability worldwide, while
the treatment gap — the proportion of people who need care but do not receive it — is
persistently large, particularly in low- and middle-income settings [1]. Common barriers
include limited numbers of trained professionals, long waiting times, cost, geographical
distance, and the stigma that surrounds help-seeking.

Digital mental health, or *e-mental health*, has emerged as a response to these constraints.
By delivering assessment, communication and psychoeducational content through the web and
mobile devices, digital services can extend reach, reduce travel and scheduling friction, and
offer a degree of privacy that some users find easier to approach than a face-to-face first
contact [2]. During and after the COVID-19 pandemic, telehealth moved from a niche option to a
mainstream mode of care delivery, and both patients and clinicians have become more accustomed
to remote consultations [3].

However, the shift to digital delivery introduces new requirements. A platform must not only
connect people; it must also establish **trust** (who is a legitimate practitioner?), support a
**complete workflow** (discovery, booking, consultation, follow-up), protect **sensitive
data**, and provide **appropriate safety messaging** when a user may be at risk. Many
prototypes demonstrate one of these capabilities but not all of them together.

eMindCare was conceived around this gap. It is a role-aware platform in which a patient can
find a verified clinician, book a session, join a secure call, message their care team,
complete a validated-style screening questionnaire, and read trustworthy resources — within a
single, coherent environment. At the same time, professionals and administrators are given the
tools needed to operate the service responsibly.

### 1.2 Motivation

The motivation for the project is both practical and technical. Practically, users seeking
mental health support often have to coordinate several disconnected services: a search engine
to find a clinician, a separate booking tool, a video-call application, an email thread for
follow-up, and unrelated websites for information. This fragmentation creates friction at
exactly the moment when a user is least able to manage it. A unified platform reduces cognitive
load and makes the care journey more legible.

Technically, the project provides an opportunity to integrate a set of modern web technologies
that are individually well understood but non-trivial to combine correctly: token-based
authentication, role-based authorisation, real-time bidirectional events, peer-to-peer media,
and a relational schema with integrity constraints. Building these into a single deployable
system demonstrates practical full-stack engineering and exposes the trade-offs that arise
when security, real-time behaviour and data integrity must coexist.

### 1.3 Significance of the Study

The study is significant in three respects. First, it offers a **reference architecture** for
a small-scale telehealth platform that others can adapt, including a documented schema, seed
data and a reproducible setup path. Second, it shows how **verified care** can be enforced
through an administrative verification workflow rather than relying on self-declared
credentials. Third, it foregrounds **safety and privacy** as first-class design concerns,
through crisis guidance, scoped access to assessment results, and server-side enforcement of
role permissions.

### 1.4 Scope

**In scope:** authentication and role management; a verified professional directory;
appointment request, approval, rejection, completion and cancellation with slot-conflict
prevention; peer-to-peer video and audio sessions; private threaded messaging with unread
counts; GAD-7 and PHQ-9 style self-assessments with severity bands and recommendations;
a searchable wellbeing resource library; an administrative console for verification, account
moderation and statistics; audit logging; a responsive user interface; and a reproducible
setup and production build path.

**Out of scope:** real payment or insurance processing, prescription management, native mobile
applications, clinical record interoperability standards such as HL7/FHIR, and formal
regulatory certification such as HIPAA or GDPR compliance auditing. The platform is a
**support** service and is explicitly not an emergency or diagnostic service.

### 1.5 Organisation of the Report

The remainder of this report is organised as follows. Chapter 2 reviews related literature and
comparable systems. Chapter 3 states the problem and the research questions. Chapter 4 defines
the aim and specific objectives. Chapter 5 establishes the theoretical background and the
conceptual framework that guide the design. Subsequent chapters present the system analysis,
design, database design, implementation, security analysis, testing, deployment, limitations,
future work and conclusions.

---

## 2. Literature Review

### 2.1 Digital Mental Health and Telehealth

Digital mental health encompasses a broad range of technologies, from fully automated
self-help applications to clinician-delivered video consultations. Reviews of the field suggest
that digital interventions can be effective for common conditions such as anxiety and
depression, particularly when they are structured, evidence-informed and supported by a
clinician [2][4]. At the same time, the literature cautions that engagement is often low,
that many commercially available applications lack an evidence base, and that privacy and
safety practices vary widely [5].

Telehealth, the remote delivery of clinical services using telecommunications technology, is
the service model most directly relevant to eMindCare. Systematic reviews of telepsychiatry and
telepsychology have generally found outcomes comparable to in-person care for several
conditions, alongside high levels of patient satisfaction [3]. The main reported challenges are
technological reliability, digital literacy, privacy concerns, and the difficulty of
establishing a therapeutic relationship without physical presence. These findings motivate a
design that prioritises clarity, reliability and trust signals such as verified credentials.

### 2.2 Existing Platforms and Service Models

Existing solutions can be grouped into four broad categories:

| Category | Examples of model | Strengths | Limitations |
| -------- | ----------------- | --------- | ----------- |
| General video-conferencing | Generic meeting tools | Familiar, low cost | No clinical workflow, no verification, no records |
| Therapist marketplaces | Commercial directories and booking sites | Large supply, convenience | Cost, variable vetting, limited self-monitoring |
| Health-system portals | Hospital telehealth portals | Integrated records, governance | Institutional access, less consumer-friendly |
| Research prototypes | Academic e-mental health systems | Innovative, evaluated | Often single-feature, not deployable |

Each category solves part of the problem. Generic tools provide communication but no care
workflow. Marketplaces provide discovery and booking but often treat verification as a
commercial rather than a governance concern. Health-system portals provide governance but may
be inaccessible to users outside the system. Research prototypes frequently demonstrate a
single capability — for example, a screening tool or a chat interface — without integrating
the full journey.

eMindCare positions itself between these categories: a self-hostable, end-to-end platform that
combines verified discovery, scheduling, real-time communication, screening and administration
in one system, without depending on a third-party telehealth SaaS provider.

### 2.3 Screening and Self-Assessment Instruments

Structured screening instruments are widely used to quantify symptom severity and to support
clinical decision-making. Two of the most established are the **Generalized Anxiety Disorder-7
(GAD-7)** and the **Patient Health Questionnaire-9 (PHQ-9)**.

The GAD-7 is a seven-item instrument scored from 0 to 21, with established cut-points for
minimal, mild, moderate and severe anxiety [6]. The PHQ-9 is a nine-item instrument scored
from 0 to 27, with bands ranging from minimal to severe depression, and it includes an item
that flags thoughts of self-harm [7]. Both instruments are brief, free to use, and have been
validated across diverse populations, which makes them suitable for digital self-assessment.

The literature also emphasises that screening tools are **not diagnostic**. Their role is to
indicate severity and prompt appropriate action, including professional follow-up and, where
indicated, crisis guidance [7]. eMindCare reflects this position: assessments produce a
severity band and a recommendation, are stored as history, and are explicitly framed as
educational rather than diagnostic, with visible crisis information.

### 2.4 Real-Time Communication Technologies

Modern web applications can support real-time interaction through two complementary
mechanisms. **WebSocket**-based libraries such as Socket.IO provide a persistent, bidirectional
channel between client and server, which is well suited to notifications, presence and
signalling [8]. **WebRTC** provides peer-to-peer audio and video, with the server acting only
as a signalling relay for session descriptions and ICE candidates; media then flows directly
between browsers [9].

The literature and practitioner guidance highlight several implementation concerns: signalling
must be authenticated, simultaneous joins can cause negotiation deadlocks, and network address
translation may require relay servers (TURN) when direct peer connections fail [9]. eMindCare
addresses the first two through authenticated sockets and a "polite peer" fallback, and
acknowledges the TURN limitation as future work.

### 2.5 Security, Privacy and Trust in Health Systems

Health data is among the most sensitive categories of personal information, and the literature
on health information systems consistently identifies confidentiality, integrity and
availability as core requirements. Common threats include credential theft, injection attacks,
broken access control and cross-site scripting [10]. Established countermeasures include
strong password hashing, token-based session management, role-based authorisation, security
headers, origin restrictions and parameterised database access [10].

Trust is also a **social** property. Users need to know that a listed practitioner is
legitimate, that their conversations are private, and that the platform is not a substitute for
emergency care. eMindCare combines technical controls (JWT, bcrypt, RBAC, Helmet, CORS,
parameterised SQL) with procedural controls (administrator verification, audit logging) and
communicative controls (crisis notices, clear scope statements).

### 2.6 Full-Stack Web Architecture

The project adopts a **three-tier architecture** — presentation, application and data — which
separates user-interface concerns from business logic and persistent storage. This separation
supports independent development and deployment, and it allows security rules to be enforced
on the server where they cannot be bypassed by the client.

The application tier exposes a **REST** interface. REST, as described by Fielding, is an
architectural style characterised by stateless interactions, uniform resource identification
and a constrained set of operations [11]. Statelessness aligns naturally with token-based
authentication, in which each request carries a signed credential. The presentation tier is a
single-page application built with React, which supports component reuse and a responsive,
interactive interface, while the data tier is a relational database chosen for its integrity
guarantees.

### 2.7 Synthesis and Identified Gap

The literature supports the effectiveness of digital and telehealth interventions, the value
of validated screening instruments, and the maturity of the technologies needed to build such
a system. It also identifies recurring weaknesses in existing platforms: fragmented workflows,
weak or absent verification, limited safety messaging, and privacy practices that lag behind
the sensitivity of the data.

The gap addressed by this project is therefore **integration and governance**: a single,
reproducible, self-hostable platform that combines verified discovery, complete appointment
management, real-time communication, validated-style screening and administrative oversight,
with security and safety treated as design requirements rather than add-ons.

---

## 3. Problem Statement

Mental health support remains difficult to access in a coherent, trustworthy and private form.
A person seeking help typically has to locate a clinician, judge whether that clinician is
legitimate, arrange an appointment, find a way to communicate, keep track of their own
symptoms, and find reliable information — often across several unrelated services. This
fragmentation increases effort and uncertainty at a time when the user may already be
vulnerable.

Existing digital solutions do not fully resolve this problem. General communication tools
provide calls and messages but no care workflow or verification. Commercial marketplaces
provide discovery and booking but treat credential verification inconsistently and may be
costly. Institutional portals provide governance but are often inaccessible outside a
particular health system. Research prototypes demonstrate individual features but are rarely
integrated into a deployable whole.

Consequently, there is a need for a platform that:

1. allows patients to discover **verified** professionals rather than unvetted listings;
2. supports the **complete appointment lifecycle**, not merely a booking form;
3. enables **real-time communication** — calls and messaging — without depending on
   third-party SaaS;
4. provides **guided, evidence-informed self-assessments** with appropriate severity bands and
   safety messaging;
5. protects sensitive data through **authentication, authorisation and secure data handling**;
   and
6. gives administrators the **visibility and controls** required to verify credentials and
   moderate the platform.

The problem this project addresses is thus the design and implementation of an integrated,
secure and reproducible mental health support platform that satisfies these six requirements
simultaneously.

### 3.1 Research Questions

The project is guided by the following questions:

- **RQ1:** How can a full-stack web platform integrate discovery, booking, communication,
  self-assessment and administration into a single coherent care journey?
- **RQ2:** How can verified care and role separation be enforced reliably on the server?
- **RQ3:** How can real-time communication (messaging and peer-to-peer calls) be delivered
  securely within the same platform?
- **RQ4:** How can validated screening instruments be presented responsibly, with appropriate
  severity interpretation and safety guidance?
- **RQ5:** How can the system be packaged so that it is reproducible, maintainable and
  deployable by others?

---

## 4. Objectives

### 4.1 General Objective

To design, implement and evaluate a secure, role-based, full-stack mental health support
platform that unifies the complete care journey — discovery, booking, communication,
self-assessment and administration — in a single deployable system.

### 4.2 Specific Objectives

1. Design and implement a secure authentication and role-based access control system for
   patients, professionals and administrators.
2. Provide a professional directory restricted to administrator-verified clinicians, with
   search by name, specialty and language.
3. Implement the complete appointment lifecycle — request, approval, rejection, completion and
   cancellation — with slot-conflict prevention.
4. Enable peer-to-peer video and audio sessions using WebRTC with Socket.IO signalling.
5. Deliver private threaded messaging with unread counts and live delivery.
6. Implement GAD-7 and PHQ-9 style self-assessments with severity bands, recommendations and
   crisis guidance.
7. Provide a searchable wellbeing resource library with professional and administrator
   authoring.
8. Build an administrative console for credential verification, account suspension and
   platform statistics.
9. Record key account and platform actions in an audit log.
10. Package the system with a documented schema, seed data and a reproducible setup and
    production build path.

### 4.3 Expected Outcomes

The expected outcome is a working, deployable platform that demonstrates the integration of
the objectives above, together with documentation sufficient for another developer or
researcher to reproduce the environment, understand the design decisions, and extend the
system.

---

## 5. Theoretical Background

This chapter establishes the concepts and models that inform the design of eMindCare. It moves
from the domain theory of health-service use and technology adoption, through the psychometric
basis of the screening instruments, to the architectural and security theories that structure
the implementation.

### 5.1 E-Health and Telehealth

**E-health** refers to the use of information and communication technologies to support health
and health care. **Telehealth** is a subset concerned with the remote delivery of services,
including consultation, monitoring and education. The theoretical rationale for telehealth
rests on the idea that care can be **decoupled from physical co-location**: if information and
communication can be transmitted reliably, then distance ceases to be an absolute barrier to
access [2][3].

Two concepts from this literature shape eMindCare. The first is **asynchronous versus
synchronous** care. Messaging and resource reading are asynchronous; video calls are
synchronous. A complete platform must support both. The second is the **care continuum**:
discovery, intake, consultation, follow-up and self-management are stages of a journey rather
than isolated transactions. eMindCare is structured around this continuum.

### 5.2 Andersen's Behavioural Model of Health Service Utilisation

Andersen's behavioural model explains health-service use as a function of **predisposing**
factors (demographics, beliefs, attitudes), **enabling** factors (income, insurance,
availability, travel) and **need** factors (perceived and evaluated health status) [12]. The
model is useful because it locates access barriers at multiple levels rather than attributing
non-use solely to individual choice.

Applied to eMindCare, the model clarifies the platform's role. It primarily targets **enabling
factors**: by reducing the effort of finding a verified professional, scheduling, and
communicating, the platform lowers practical barriers to use. It also supports **need
recognition** through self-assessment, which can help a user interpret their symptoms and
decide whether to seek care. The model thus provides a rationale for combining discovery,
scheduling and screening in one system.

### 5.3 Technology Acceptance Model and UTAUT

The **Technology Acceptance Model (TAM)** proposes that a user's intention to use a system is
driven mainly by **perceived usefulness** and **perceived ease of use** [13]. The **Unified
Theory of Acceptance and Use of Technology (UTAUT)** extends this with **social influence** and
**facilitating conditions**, moderated by factors such as age, experience and voluntariness
[14].

These theories inform concrete design decisions. Perceived usefulness is supported by
features that complete a real task end-to-end (book, call, message, assess). Perceived ease of
use is supported by a consistent design system, clear navigation, empty states and feedback
through toasts and loading indicators. Facilitating conditions are supported by a reproducible
setup, clear documentation and a responsive interface that works across devices. Social
influence — the sense that a service is legitimate — is supported by credential verification
and visible trust signals.

### 5.4 Psychometric Theory of Screening Instruments

Screening instruments rest on **psychometric theory**, which concerns the reliability and
validity of measurement. Reliability refers to consistency; validity refers to whether an
instrument measures the construct it claims to measure. The GAD-7 and PHQ-9 were developed and
validated as brief measures of anxiety and depression severity, with published cut-points that
map scores to severity bands [6][7].

Two theoretical points are important for a digital implementation. First, **scoring must be
deterministic and transparent**: the same responses must always produce the same score and
band. eMindCare implements this by defining instruments declaratively and computing the score
from item values. Second, **interpretation must be cautious**: a band is an indicator, not a
diagnosis. The platform therefore presents recommendations and crisis guidance rather than
diagnostic claims, and it flags the PHQ-9 self-harm item for immediate safety messaging.

### 5.5 Role-Based Access Control (RBAC)

**Role-Based Access Control** is a model in which permissions are assigned to roles rather than
to individual users, and users are granted roles [15]. RBAC simplifies administration, supports
the principle of **least privilege**, and makes access rules auditable. The core elements are
users, roles, permissions and sessions.

eMindCare implements RBAC with three roles — patient, professional and administrator — and
enforces permissions on the server through authentication and role-checking middleware. The
model is extended with **ownership checks**: a professional may act only on their own
appointments, and messages are visible only to their participants. This combination of role
and ownership reflects the least-privilege principle and is central to the platform's security
theory.

### 5.6 Client–Server and Three-Tier Architecture

The **client–server model** separates service requesters from service providers. The
**three-tier architecture** refines this by separating presentation, application logic and data
storage. Each tier has a distinct responsibility and can be reasoned about, tested and
deployed somewhat independently.

The theoretical benefit is **separation of concerns**. Business rules — who may approve an
appointment, what constitutes a valid booking, how a score maps to a band — live in the
application tier, where they can be enforced consistently. The data tier enforces **integrity**
through keys, constraints and transactions. The presentation tier focuses on usability. This
structure underpins the entire implementation and explains why the server, not the client, is
treated as the source of truth for authorisation.

### 5.7 REST and Stateless Interaction

**REST** (Representational State Transfer) is an architectural style defined by constraints
including client–server separation, statelessness, cacheability, a uniform interface and a
layered system [11]. **Statelessness** is especially relevant: each request contains all the
information needed to process it, so the server does not need to retain per-client session
state.

This aligns with **token-based authentication**. A JSON Web Token encodes the user's identity
and role and is verified on each request, so the server can authorise without a server-side
session store [16]. The trade-off — revocation is harder than with server sessions — is
acknowledged and mitigated by re-loading the user and checking account status on each request.

### 5.8 Real-Time Communication Theory

Real-time web communication relies on **event-driven** and **peer-to-peer** models.
Socket.IO implements an event-driven model over a persistent connection, with rooms for
scoped delivery; it is well suited to notifications, presence and signalling [8]. WebRTC
implements a peer-to-peer model for media, using **signalling** to exchange session
descriptions and network candidates before media flows directly between peers [9].

The theory of **NAT traversal** explains why signalling alone is sometimes insufficient:
peers behind restrictive network address translators may be unable to connect directly, which
is why relay servers (TURN) exist. eMindCare uses STUN-based discovery and acknowledges TURN as
necessary for full reliability. The **offer/answer** negotiation model, and the need to handle
simultaneous offers, motivates the "polite peer" fallback used in the implementation.

### 5.9 Conceptual Framework

The theories above combine into the conceptual framework below. Domain theories (telehealth,
Andersen, TAM/UTAUT, psychometrics) define *what* the platform should do and *why*; architectural
and security theories (three-tier, REST, RBAC, real-time models) define *how* it should be
built.

```
        ┌──────────────────────────────────────────────────────────┐
        │                    DOMAIN THEORY                          │
        │  Telehealth · Andersen's model · TAM/UTAUT · Psychometrics │
        │  → accessible, useful, trustworthy, responsible care       │
        └───────────────────────────┬──────────────────────────────┘
                                    │ informs
                                    ▼
        ┌──────────────────────────────────────────────────────────┐
        │                  SYSTEM CAPABILITIES                      │
        │  Verified directory · Appointments · Calls · Messaging     │
        │  Self-assessment · Resources · Administration · Audit      │
        └───────────────────────────┬──────────────────────────────┘
                                    │ realised through
                                    ▼
        ┌──────────────────────────────────────────────────────────┐
        │              ARCHITECTURE & SECURITY THEORY               │
        │  Three-tier · REST/stateless · RBAC · Real-time models     │
        │  → separation of concerns, least privilege, integrity      │
        └──────────────────────────────────────────────────────────┘
```

This framework guides the analysis, design and implementation chapters that follow: each
feature can be traced to a domain need, and each control can be traced to an architectural or
security principle.

---

## References

1. World Health Organization. (2022). *World mental health report: Transforming mental health
   for all*. Geneva: WHO.
2. Fairburn, C. G., & Patel, V. (2017). The impact of digital technology on psychological
   treatments and their dissemination. *Behaviour Research and Therapy*, 88, 19–25.
3. Torous, J., & Firth, J. (2016). The digital placebo effect: mobile mental health meets
   clinical psychiatry. *The Lancet Psychiatry*, 3(2), 100–102.
4. Hollis, C., Falconer, C. J., Martin, J. L., et al. (2017). Annual research review: Digital
   health interventions for children and adolescents with mental health problems — a
   systematic and meta-analytic review. *Journal of Child Psychology and Psychiatry*, 58(4),
   474–503.
5. Torous, J., Nicholas, J., Larsen, M. E., Firth, J., & Christensen, H. (2018). Clinical
   review of user engagement with digital psychiatric intervention technologies.
   *JAMA Psychiatry*, 75(10), 1075–1084.
6. Spitzer, R. L., Kroenke, K., Williams, J. B. W., & Löwe, B. (2006). A brief measure for
   assessing generalized anxiety disorder: the GAD-7. *Archives of Internal Medicine*,
   166(10), 1092–1097.
7. Kroenke, K., Spitzer, R. L., & Williams, J. B. W. (2001). The PHQ-9: validity of a brief
   depression severity measure. *Journal of General Internal Medicine*, 16(9), 606–613.
8. Socket.IO. (2024). *Socket.IO documentation*. https://socket.io/docs
9. MDN Web Docs. (2024). *WebRTC API*. https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
10. OWASP Foundation. (2021). *OWASP Application Security Verification Standard*. https://owasp.org
11. Fielding, R. T. (2000). *Architectural styles and the design of network-based software
    architectures* (Doctoral dissertation). University of California, Irvine.
12. Andersen, R. M. (1995). Revisiting the behavioral model and access to medical care: does it
    matter? *Journal of Health and Social Behavior*, 36(1), 1–10.
13. Davis, F. D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of
    information technology. *MIS Quarterly*, 13(3), 319–340.
14. Venkatesh, V., Morris, M. G., Davis, G. B., & Davis, F. D. (2003). User acceptance of
    information technology: Toward a unified view. *MIS Quarterly*, 27(3), 425–478.
15. Sandhu, R. S., Coyne, E. J., Feinstein, H. L., & Youman, C. E. (1996). Role-based access
    control models. *IEEE Computer*, 29(2), 38–47.
16. Jones, M., Bradley, J., & Sakimura, N. (2015). *JSON Web Token (JWT)* (RFC 7519). IETF.
17. React. (2024). *React documentation*. https://react.dev
18. Express. (2024). *Express documentation*. https://expressjs.com
19. MySQL. (2024). *MySQL 8.0 reference manual*. https://dev.mysql.com/doc

---

*End of front matter and introductory chapters.*
