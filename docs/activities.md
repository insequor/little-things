# Activities

Configuring and tracking activities is central to Little Things. An activity is a reusable definition of something the user wants to record, measure, and improve. This document describes an exploratory spike, not a production contract.

## Spike scope

The `/spikes/activities/` spike is a small working prototype for trying ideas in the browser. It should make it easy to:

1. Define an activity and its custom fields.
2. Record a dated session for that activity.
3. Configure a numeric sum goal for a calendar period.
4. Configure readable rules and evaluate them against session history.
5. View activity cards, recent sessions, goal progress, and rule status.

The point is to see the core loop in action and learn what feels useful. Keep implementation deliberately lightweight; defer edge cases and production-grade data handling until the prototype gives us something concrete to evaluate. The spike is deterministic and browser-local; AI and OneDrive are later explorations.

## MVP behavior

### Activity definitions

The prototype supports creating and editing activity definitions with a name, tags, and a custom field. The sample Rowing, Running, and Journal definitions show how activities can have different fields. Field types, units, and required state are lightweight UI choices for exploring the model, not a finalized type system.

### Sessions

A session records an activity, date, start time, duration, custom values, and an optional note. Users can log sessions from the dashboard or an activity card, then see them in the recent-session list. Basic field entry is enough for this spike; comprehensive validation and field-change migrations are deferred.

### Goals

The prototype demonstrates a weekly goal that sums one numeric activity field. Goal cards show the current total and target. Other goal types and calendar options can wait until the display proves useful.

### Rules

The prototype accepts one readable comparison expression per activity, such as `duration >= 5 min`. It previews pass, warning, or unable-to-evaluate status for a session and never blocks saving. This is a small demonstration, not a general-purpose rule language.

## Rough data shape

This sketch communicates the idea only. The implementation can change as we try it.

```text
Activity
  id
  name
  tags
  fields
  goals
  rules

Field
  id
  name
  type
  unit
  required
  defaultValue

Session
  id
  activityId
  date
  startTime
  duration
  values

Goal
  id
  activityId
  fieldId
  period
  target

Rule
  id
  activityId
  expression
  combineMode
```

This is not a commitment to a final storage schema.

## Persistence for the spike

The spike uses browser local storage and provides JSON export/import so the prototype can be tried without sign-in. OneDrive persistence and synchronization are deferred.

## Dashboard

The dashboard shows:

- Activity cards with name and tags.
- Today's/weekly status for configured goals.
- Recent sessions for each activity.
- A simple rule status for the relevant session or period.
- Links to add or edit activities and sessions.

Keep the dashboard usable on narrow screens. Charts are not needed.

## Delete and editing behavior

The prototype prevents deleting an activity while it has sessions. More complete dependency handling and safe field migrations are deferred.

## Future concepts, not MVP requirements

- Tags and categories for cross-activity goals and rules.
- Rules involving one named activity or category, such as a break after running.
- Streak and session-count goals.
- LLM-generated activity definitions and natural-language rules.
- LLM as a rule/controller/coach layer with cost controls.
- Lean or another proof-oriented rule language.
- JavaScript rule expressions or a sandboxed scripting engine.
- OneDrive synchronization and conflict handling.
- Images and audio attachments.
- Hierarchical categories.

A future rule language should be chosen only after the prototype shows what real rules are needed. Lean and other proof-oriented approaches remain separate research ideas, not part of this MVP.