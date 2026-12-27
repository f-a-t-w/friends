# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People whose close friends are spread across different cities and countries. They open the app to see roughly where everyone is and to notice when someone is near enough to meet.

## Product Purpose

A private map of the people you care about. Above all it should spark meetups: help someone notice which friends are roughly nearby and get together. It succeeds when looking at the map leads to friends seeing each other.

## Positioning

Friends appear only to about 25km, never precisely. The exact coordinate is never stored: it is snapped to a stable grid cell, secretly offset per user, before anything is saved.

## Operating Context

- The signed-in home screen is an interactive map of friends. Selecting a friend shows their approximate place, when it was updated, and a way to message them.
- People connect through friend requests and invite links, and talk in one-to-one chat.
- People set their own location by device detection, city search, or a point on the map. They can pause sharing or remove their location at any time.

## Capabilities and Constraints

- Locations update when a person sets them. This is not live tracking, so designs must not imply a friend's position is current or exact.
- The map always keeps at least 250km visible along its short edge. This applies to gestures, clusters and programmatic focus.
- Map tiles must come from a first-party-hosted, OSM-derived style with visible `© OpenStreetMap contributors` attribution. Without one, the app uses its built-in offline atlas.
- Avatars are currently generated (gradient and initials), with no photo uploads. This is how it works today, not a confirmed permanent commitment.
- Not built: real email delivery, OAuth sign-in, realtime sockets, group chat, rate limiting.
- There is no dedicated "who is nearby" or meetup-planning feature. Whether to add one is undecided.

## Brand Commitments

- The full name is "friends around the World", with a fat W that is also the logo. Inside the app it is shortened to "friends". Apart from the W, it is lowercase.
- The voice is quiet, calm and plain.

## Evidence on Hand

- `npm run seed` creates a demo world of 100 fictional friends. They are not real users.
- No testimonials, press, usage numbers or case studies exist. Do not invent any.

## Product Principles

1. The map comes first. It stays the home screen and the centre of the app.
2. Never show or imply an exact location.
3. Help people notice a chance to meet, and make the next step easy.
4. Stay quiet: encourage meetups without pressure.
