# Project Overview

## 1. Product Vision

The app is a simple, user-friendly nutrition and fitness companion
designed to make tracking calories, weight, food habits, and exercise
feel easy, engaging, and rewarding.

The goal is not to create another complicated calorie counter. The app
should help users understand their habits, make everyday food decisions,
and stay consistent through a playful experience that encourages them to
return and complete their daily tracking.

## 2. Core Product Principles

-   **Simple first:** Everyday tracking should take as little effort as
    reasonably possible.
-   **Engaging, not demanding:** Use visual progress, satisfying
    interactions, and gentle gamification to make tracking rewarding.
-   **Personalized over time:** Learn from users' preferences and
    routines rather than relying only on generic recommendations.
-   **Helpful, not judgmental:** Encourage consistency without shaming
    users for missed days, imperfect logs, or food choices.
-   **Modular and extensible:** Build the app so future AI providers and
    services can be integrated without redesigning the entire
    application.
-   **Privacy-conscious:** Collect only information needed to provide
    the app's features, explain how it is used, and protect it
    appropriately.

## 3. Main Product Areas

### 3.1 Nutrition and Calorie Tracking

Provide a straightforward way for users to track food intake and monitor
relevant nutrition goals, including calories and macronutrients where
supported.

The experience should make it easy to: - Log meals and foods. - See
progress towards daily goals. - Understand nutrition totals at a
glance. - Revisit frequently used or favourite foods. - Review progress
over time.

### 3.2 Weight and Progress Tracking

Allow users to record their weight and view changes over time in a
clear, supportive way. Present trends without making users feel judged
by normal day-to-day fluctuations.

### 3.3 Gamified Daily Experience

The interface should make users feel motivated to complete their daily
tracking.

Potential elements include: - Calorie or nutrition progress bars that
fill as users log their intake. - Circular progress indicators and pie
charts that become more complete or change colour as goals are
tracked. - Daily completion indicators. - Streaks, milestones, and
achievements. - Small animations and satisfying feedback when users
complete actions.

Gamification should reward consistency and participation, not
perfection. Avoid punishing users for missing a day or failing to meet a
target. Visual indicators must communicate progress accurately and
should not encourage unsafe restriction or excessive exercise.

### 3.4 Personalized Learning Period

The app should have an initial learning period of approximately 2--3
weeks.

Use a hybrid approach:

**Lightweight active questions** - Ask a small number of simple
onboarding questions. - Use occasional, optional multiple-choice
questions during normal app use. - Keep questions short, clear, and easy
to answer. - Avoid repeatedly interrupting the user's experience.

**Passive learning** - Learn from food and meal logs. - Identify
recurring food choices and meal patterns. - Learn stated preferences and
dietary restrictions. - Use inventory activity and other relevant app
interactions when available and permitted.

After enough information has been collected, use these observations to
make more relevant suggestions. Do not imply that the system understands
a user perfectly after a fixed number of days. Personalization should
improve gradually as reliable information becomes available.

### 3.5 AI Nutrition Assistance

The planned nutrition assistant may: - Help users assess how a food fits
their stated goals and preferences. - Suggest alternative foods or
meals. - Consider available household ingredients. - Explain
recommendations in clear, understandable language.

Recommendations should be contextual rather than labelling foods as
universally good or bad. The system should account for allergies,
dietary restrictions, preferences, and uncertainty in nutrition
estimates. It should not diagnose conditions or replace professional
medical or dietetic advice.

### 3.6 Household Food Inventory and Grocery Lists

Help users keep track of food they have at home.

Planned capabilities: - Add foods and quantities to a household
inventory. - Track or estimate when items are running low. - Notify
users when they may need to restock. - Add items to a quick grocery
list. - Make it easy to move items from inventory needs to a shopping
list.

The long-term goal is to connect inventory information with meal ideas
and nutrition recommendations.

### 3.7 Exercise and Fitness Tracking

Provide a simple exercise log that can store information such as: -
Exercises performed. - Sets and repetitions. - Other relevant workout
details as the feature develops. - Workout history and progress.

A future fitness assistant may provide general guidance about exercise
technique, muscle groups, training plans, and recovery. Advice should be
appropriately cautious, avoid medical diagnosis, and encourage users to
seek qualified help for injuries or persistent pain.

## 4. AI Architecture Direction

AI features are part of the product vision, but they do not all need to
be implemented immediately.

For the initial development stages: - Create clear placeholders and
well-defined interfaces for planned AI features. - Keep the app usable
when AI services are unavailable or not yet connected. - Avoid tightly
coupling the app to one AI provider. - Keep model and workflow choices
replaceable. - Later evaluate external AI APIs, specialized models,
custom workflows, and the feasibility of building custom models.

Potential AI responsibilities include: 1. Nutrition and food suitability
assistance. 2. Food and meal alternative recommendations. 3. Personal
habit learning and personalization. 4. Exercise and recovery
information.

The actual implementation and model choices should be decided separately
after the product requirements and available data are understood.

## 5. Intended User Experience

The app should feel: - Easy to understand without lengthy
instructions. - Fast to use for everyday logging. - Visually clear,
modern, and welcoming. - Rewarding through visible progress. -
Personalized without asking too many questions. - Supportive rather than
judgmental.

The interface should prioritize clear information hierarchy, accessible
colours and contrast, readable typography, consistent components, and
clear button labels. Avoid relying on colour alone to communicate
important information.

## 6. Technology Context

The existing project has been developed using: - React Native. - Expo. -
Supabase. - AsyncStorage for some locally persisted app data. - GitHub
for source control.

These details describe the known project context and should be verified
against the actual repository before technical decisions are made. This
document does not prescribe a new architecture or authorize replacing
existing implementations.

## 7. Development Approach

The product vision contains both current and future capabilities. Do not
assume that every feature described here already exists.

Development should proceed incrementally: 1. Audit the existing
application and identify what is implemented. 2. Preserve working
functionality. 3. Improve the core tracking experience. 4. Establish a
consistent design system and engaging progress experience. 5. Develop
inventory and grocery workflows. 6. Add the personalization foundation.
7. Integrate AI features gradually when their requirements and workflows
are ready. 8. Expand exercise tracking and its assistant. 9. Prepare
privacy, accessibility, security, and legal requirements before public
release.

Claude Code and other development tools may recommend better technical
or design approaches. Significant changes should be explained before
implementation, and existing functionality must be protected.

## 8. Important Distinction

This document describes the intended product direction. It is not a
record of verified implementation status, a database specification, a
technical architecture specification, or a legal compliance assessment.

The repository, running application, and backend configuration must be
inspected to establish what currently exists.
