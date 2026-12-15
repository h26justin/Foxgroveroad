'use server'

/**
 * Server-action surface for every booking mutation in the app (House page,
 * booking panel, new-booking form, housekeeping pre-arrival checklist).
 *
 * The implementations — each guarded with requireRole — live in the
 * canonical server-only modules under lib/bookings/. Next.js only allows a
 * 'use server' file to export async functions it defines itself, so each
 * export here is a one-line pass-through.
 */

import * as requests from '@/lib/bookings/requests'
import * as create from '@/lib/bookings/create'
import * as beds from '@/lib/bookings/beds'
import * as guestList from '@/lib/bookings/guest-list'
import * as prearrival from '@/lib/bookings/prearrival'

// ─── Requests ────────────────────────────────────────────────────────

export async function approveRequest(formData: FormData) {
  return requests.approveRequest(formData)
}

export async function declineRequest(formData: FormData) {
  return requests.declineRequest(formData)
}

export async function cancelApprovedBooking(requestId: string) {
  return requests.cancelApprovedBooking(requestId)
}

export async function editRequestDates(
  requestId: string,
  newCheckIn: string,
  newCheckOut: string,
) {
  return requests.editRequestDates(requestId, newCheckIn, newCheckOut)
}

export async function createBookingForUser(formData: FormData) {
  return requests.createBookingForUser(formData)
}

export async function createBookingWithGuests(formData: FormData) {
  return create.createBookingWithGuests(formData)
}

export async function deleteBookingPermanently(requestId: string) {
  return requests.deleteBookingPermanently(requestId)
}

// ─── Beds ────────────────────────────────────────────────────────────

export async function moveBookingToRoomAndDates(
  bookingId: string,
  newRoomId: string,
  newCheckIn: string,
  newCheckOut: string,
) {
  return beds.moveBookingToRoomAndDates(bookingId, newRoomId, newCheckIn, newCheckOut)
}

export async function movePillToBed(bookingId: string, newBedId: string) {
  return beds.movePillToBed(bookingId, newBedId)
}

export async function addGuestToFirstAvailableBed(requestId: string, guestName: string) {
  return beds.addGuestToFirstAvailableBed(requestId, guestName)
}

export async function renameGuest(bookingId: string, newName: string) {
  return beds.renameGuest(bookingId, newName)
}

export async function removeGuest(bookingId: string) {
  return beds.removeGuest(bookingId)
}

export async function assignCanonicalGuestToBed(
  requestId: string,
  guestId: string,
  bedId: string,
) {
  return beds.assignCanonicalGuestToBed(requestId, guestId, bedId)
}

export async function assignCanonicalGuestToRoom(
  requestId: string,
  guestId: string,
  roomId: string,
) {
  return beds.assignCanonicalGuestToRoom(requestId, guestId, roomId)
}

export async function togglePrearrivalCheck(
  requestId: string,
  templateId: string,
  roomId: string,
  shouldCheck: boolean,
) {
  return prearrival.togglePrearrivalCheck(requestId, templateId, roomId, shouldCheck)
}

// ─── Guest list ──────────────────────────────────────────────────────

export async function addGuestToBookingList(formData: FormData) {
  return guestList.addGuestToBookingList(formData)
}

export async function restoreGuestToBookingList(requestId: string, guestId: string) {
  return guestList.restoreGuestToBookingList(requestId, guestId)
}

export async function removeGuestFromBookingList(requestId: string, guestId: string) {
  return guestList.removeGuestFromBookingList(requestId, guestId)
}
