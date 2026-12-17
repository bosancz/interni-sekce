import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { PaginationOptions } from "src/helpers/pagination";
import { toPrefixTsQuery } from "src/helpers/search";
import { applySort } from "src/helpers/sort";
import { Group } from "src/models/members/entities/group.entity";
import { Member } from "src/models/members/entities/member.entity";
import { MemberRoles } from "src/models/members/schema/member-roles";
import { MemberNotFoundError } from "src/models/members/errors/member-not-found.error";
import { sortMemberContacts } from "src/models/members/helpers/member-contacts";
import { Brackets, FindOptionsSelect, Repository } from "typeorm";
import { EventAttendee, EventAttendeeType } from "../entities/event-attendee.entity";
import { EventExpense, EventExpenseTypes } from "../entities/event-expense.entity";
import { Event, EventKinds, EventStates } from "../entities/event.entity";
import { getEventLeaders } from "../helpers/event-leaders";

export interface GetEventsOptions extends PaginationOptions {
	year?: number[];
	status?: string[];
	search?: string;
	memberId?: number;
	leaderId?: number;
	noleader?: boolean;
	deleted?: boolean;
	dateFrom?: string;
	dateTill?: string;
	groups?: boolean;
}

@Injectable()
export class EventsRepository {
	constructor(
		@InjectRepository(Event) private eventsRepository: Repository<Event>,
		@InjectRepository(EventAttendee) private eventAttendeesRepository: Repository<EventAttendee>,
		@InjectRepository(EventExpense) private eventExpensesRepository: Repository<EventExpense>,
	) {}

	async getEvents(options: GetEventsOptions = {}, where: Brackets | string = "1=1") {
		const q = this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.status",
				"events.statusNote",
				"events.dateFrom",
				"events.dateTill",
				"events.type",
				"events.place",
				"events.description",
				"events.meetingPlaceStart",
				"events.meetingPlaceEnd",
			])
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.where(where);

		if (options.groups) q.leftJoinAndSelect("events.groups", "groups");

		applySort(
			q,
			options,
			{ name: "events.name", dateFrom: "events.dateFrom", status: "events.status" },
			{ column: "events.dateFrom", order: "DESC" },
		);

		if (options.limit) {
			q.take(options.limit ?? 25);
		}

		if (options.offset) {
			q.skip(options.offset ?? 0);
		}

		if (options.year?.length) {
			q.andWhere(
				new Brackets((qb) => {
					for (const [index, year] of options.year!.entries()) {
						qb.orWhere(`events.date_till >= :yearStart${index} AND events.date_from <= :yearEnd${index}`, {
							[`yearStart${index}`]: `${year}-01-01`,
							[`yearEnd${index}`]: `${year}-12-31`,
						});
					}
				}),
			);
		}

		if (options.dateFrom) q.andWhere("events.dateTill >= :dateFrom", { dateFrom: options.dateFrom });
		if (options.dateTill) q.andWhere("events.dateFrom <= :dateTill", { dateTill: options.dateTill });

		if (options.status?.length) q.andWhere("events.status IN (:...statuses)", { statuses: options.status });

		if (options.search) {
			const search = toPrefixTsQuery(options.search);
			if (search) q.andWhere("events.searchVector @@ to_tsquery('simple_unaccent', :search)", { search });
		}

		if (options.memberId) q.andWhere("attendees.member_id = :memberId", { memberId: options.memberId });

		if (options.leaderId)
			q.andWhere(
				"EXISTS (SELECT 1 FROM events_attendees ea WHERE ea.event_id = events.id AND ea.type = 'leader' AND ea.member_id = :leaderId)",
				{ leaderId: options.leaderId },
			);

		if (options.noleader) q.andWhere("attendees.member_id IS NULL");

		if (options.deleted) q.withDeleted().andWhere("events.deleted_at IS NOT NULL");

		const events = await q.getMany();

		for (const event of events) {
			event.leaders = getEventLeaders(event.attendees);
		}

		return events;
	}

	async getPublicProgram(options: { dateFrom?: string; dateTill?: string; limit?: number } = {}) {
		const q = this.publicProgramQuery(options.dateFrom ?? this.defaultProgramFrom()).take(
			Math.min(options.limit ?? 100, 100),
		);

		if (options.dateTill) q.andWhere("events.dateFrom <= :dateTill", { dateTill: options.dateTill });

		return this.withLeaders(await q.getMany());
	}

	async getPublicProgramIcal(options: { dateFrom?: string } = {}) {
		const q = this.publicProgramQuery(options.dateFrom ?? this.defaultProgramFrom());

		return this.withLeaders(await q.getMany());
	}

	async getPublicEvent(id: number) {
		const event = await this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.type",
				"events.dateFrom",
				"events.dateTill",
				"events.leadersEvent",
				"events.river",
				"events.waterKm",
			])
			.leftJoinAndSelect("events.groups", "groups")
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.where("events.id = :id", { id })
			.andWhere("events.status = :status", { status: EventStates.public })
			.getOne();

		return event ? this.withLeaders([event])[0] : null;
	}

	async getEventReport(id: number): Promise<string | null> {
		const event = await this.eventsRepository
			.createQueryBuilder("events")
			.select(["events.id", "events.report"])
			.where("events.id = :id", { id })
			.withDeleted()
			.getOne();

		return event?.report ?? null;
	}

	async getReportsYears() {
		return this.eventsRepository
			.createQueryBuilder("events")
			.select("DISTINCT EXTRACT(YEAR FROM events.dateFrom)", "year")
			.where("events.reportPublishedAt IS NOT NULL")
			.orderBy("year", "DESC")
			.getRawMany<{ year: string }>()
			.then((years) => years.map((y) => parseInt(y.year)));
	}

	async getReports(options: { limit?: number; offset?: number; year?: number[]; search?: string } = {}) {
		const q = this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.type",
				"events.status",
				"events.dateFrom",
				"events.dateTill",
				"events.leadersEvent",
				"events.report",
				"events.reportPublishedAt",
				"events.river",
				"events.waterKm",
			])
			.leftJoinAndSelect("events.groups", "groups")
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.leftJoin("events.album", "album")
			.addSelect(["album.id", "album.name", "album.status", "album.chronicleFileName"])
			.where("events.reportPublishedAt IS NOT NULL")
			.orderBy("events.reportPublishedAt", "DESC")
			.addOrderBy("events.id", "DESC")
			.take(Math.min(options.limit ?? 20, 100))
			.skip(options.offset ?? 0);

		if (options.year?.length)
			q.andWhere("EXTRACT(YEAR FROM events.dateFrom) IN (:...years)", { years: options.year });

		if (options.search?.trim())
			q.andWhere("unaccent(events.name) ILIKE unaccent(:search)", { search: `%${options.search.trim()}%` });

		return this.withLeaders(await q.getMany());
	}

	async getCamps(where: Brackets | string = "1=1") {
		const events = await this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.status",
				"events.dateFrom",
				"events.dateTill",
				"events.type",
				"events.kind",
				"events.place",
				"events.river",
				"events.campTheme",
			])
			.leftJoinAndSelect("events.groups", "groups")
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.leftJoin("events.album", "album")
			.addSelect(["album.id", "album.name", "album.status"])
			.where(where)
			.andWhere("events.kind <> :akce", { akce: EventKinds.akce })
			.orderBy("events.dateFrom", "DESC")
			.addOrderBy("events.id", "DESC")
			.getMany();

		return this.withLeaders(events);
	}

	async getEventsAttendeeCounts(eventIds: number[]) {
		const result = new Map<number, { attendees: number; children: number }>();
		if (!eventIds.length) return result;

		const rows: { event_id: number; attendees: string; children: string }[] =
			await this.eventsRepository.manager.query(
				`SELECT event_id, COUNT(*) AS attendees, COUNT(*) FILTER (WHERE role = $2) AS children
			FROM events_attendees WHERE event_id = ANY($1) GROUP BY event_id`,
				[eventIds, MemberRoles.dite],
			);

		for (const id of eventIds) result.set(id, { attendees: 0, children: 0 });
		for (const row of rows)
			result.set(row.event_id, { attendees: Number(row.attendees), children: Number(row.children) });

		return result;
	}

	async getReportsAccounting(eventIds: number[]) {
		const result = new Map<
			number,
			{ persons: number; expenses: { type: EventExpenseTypes | null; total: number }[] }
		>();
		if (!eventIds.length) return result;

		const persons: { event_id: number; persons: string }[] = await this.eventsRepository.manager.query(
			`SELECT event_id, COUNT(*) AS persons FROM events_attendees WHERE event_id = ANY($1) GROUP BY event_id`,
			[eventIds],
		);
		const expenses: { event_id: number; type: EventExpenseTypes | null; total: string }[] =
			await this.eventsRepository.manager.query(
				`SELECT event_id, type, SUM(amount) AS total FROM events_expenses WHERE event_id = ANY($1) AND amount IS NOT NULL GROUP BY event_id, type`,
				[eventIds],
			);

		for (const id of eventIds) result.set(id, { persons: 0, expenses: [] });
		for (const row of persons) result.get(row.event_id)!.persons = Number(row.persons);
		for (const row of expenses)
			result.get(row.event_id)!.expenses.push({ type: row.type, total: Number(row.total) });

		return result;
	}

	private publicProgramQuery(dateFrom: string) {
		return this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.status",
				"events.publishedAt",
				"events.cancelledAt",
				"events.dateFrom",
				"events.dateTill",
				"events.timeFrom",
				"events.timeTill",
				"events.type",
				"events.place",
				"events.description",
				"events.meetingPlaceStart",
				"events.meetingPlaceEnd",
				"events.leadersEvent",
				"events.hasRegistration",
			])
			.leftJoinAndSelect("events.groups", "groups")
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.where("events.status IN (:...statuses)", { statuses: [EventStates.public, EventStates.cancelled] })
			.andWhere("events.dateTill >= :dateFrom", { dateFrom })
			.orderBy("events.dateFrom", "ASC")
			.addOrderBy("events.timeFrom", "ASC", "NULLS FIRST");
	}

	private withLeaders(events: Event[]) {
		for (const event of events) {
			event.leaders = getEventLeaders(event.attendees);
		}

		return events;
	}

	private defaultProgramFrom() {
		const from = new Date();
		from.setDate(from.getDate() - 3);
		return from.toISOString().slice(0, 10);
	}

	async getEvent(id: number, options: { select?: FindOptionsSelect<Event>; leaders?: boolean } = {}) {
		const event = await this.eventsRepository.findOne({
			where: { id },
			select: options.select,
			relations: { album: true },
			withDeleted: true,
		});
		if (!event) return null;

		const leaderAttendees = await this.eventAttendeesRepository.find({
			where: { eventId: id, type: EventAttendeeType.leader },
			relations: { member: true },
			withDeleted: true,
		});
		event.attendees = leaderAttendees;
		event.leaders = getEventLeaders(leaderAttendees);

		return event;
	}

	async getDeletedEvents(where: Brackets | string = "1=1") {
		const q = this.eventsRepository
			.createQueryBuilder("events")
			.select([
				"events.id",
				"events.name",
				"events.status",
				"events.statusNote",
				"events.dateFrom",
				"events.dateTill",
				"events.type",
				"events.deletedAt",
			])
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.leftJoinAndSelect("attendees.member", "leaders")
			.withDeleted()
			.where(where)
			.andWhere("events.deleted_at IS NOT NULL")
			.orderBy("events.deletedAt", "DESC");

		const events = await q.getMany();

		for (const event of events) {
			event.leaders = getEventLeaders(event.attendees);
		}

		return events;
	}

	async hardDeleteEvent(id: number) {
		await this.eventsRepository.delete({ id });
	}

	async createEvent(data: Partial<Event>) {
		if (data.groupsIds) {
			data.groups = data.groupsIds.map((id) => ({ id }) as Group);
			delete data.groupsIds;
		}

		return this.eventsRepository.save(data);
	}

	async updateEvent(id: number, data: Partial<Event>) {
		if (data.groupsIds) {
			data.groups = data.groupsIds.map((id) => ({ id }) as Group);
			delete data.groupsIds;
		}

		data.id = id;

		if (data.status !== undefined) {
			const current = await this.eventsRepository.findOne({
				where: { id },
				select: { id: true, status: true, publishedAt: true },
			});
			if (current && current.status !== data.status) {
				const now = new Date();
				if (data.status === EventStates.public) {
					if (current.status !== EventStates.cancelled || !current.publishedAt) data.publishedAt = now;
					data.cancelledAt = null;
				} else if (data.status === EventStates.cancelled) {
					data.cancelledAt = now;
				} else {
					data.publishedAt = null;
					data.cancelledAt = null;
				}
			}
		}

		return this.eventsRepository.save(data);
	}

	async deleteEvent(id: number) {
		await this.eventsRepository.softRemove({ id });
	}

	async restoreEvent(id: number) {
		await this.eventsRepository.restore({ id });
		await this.updateEvent(id, { status: EventStates.draft });
	}

	async getEventsYears() {
		const q = this.eventsRepository
			.createQueryBuilder("events")
			.distinct(true)
			.select("EXTRACT('YEAR' FROM events.dateFrom) AS year")
			.withDeleted();

		return q.getRawMany<{ year: number }>().then((res) => res.map((r) => r.year));
	}

	async getEventsStatuses() {
		const q = this.eventsRepository
			.createQueryBuilder("events")
			.distinct(true)
			.select("events.status", "status")
			.withDeleted();

		return q.getRawMany<{ status: string }>().then((res) => res.map((r) => r.status));
	}

	async getEventAttendees(id: number) {
		const q = this.eventAttendeesRepository
			.createQueryBuilder("attendee")
			.where("attendee.event_id = :id", { id })
			.leftJoinAndSelect("attendee.member", "member")
			.leftJoinAndSelect("member.contacts", "contacts")
			.leftJoinAndSelect("member.groupMemberships", "groupMemberships")
			.leftJoinAndSelect("member.membership", "membership")
			.leftJoinAndSelect("attendee.event", "event")
			.leftJoinAndSelect("event.attendees", "leaders", "leaders.type = :type", { type: "leader" })
			.select(["attendee", "member", "contacts", "groupMemberships", "membership", "event.id", "leaders"])
			.withDeleted();

		const attendees = await q.getMany();

		for (const attendee of attendees) {
			if (attendee.member?.contacts) attendee.member.contacts = sortMemberContacts(attendee.member.contacts);
		}

		return attendees;
	}

	async getEventAttendee(eventId: number, memberId: number) {
		return this.eventAttendeesRepository.findOne({
			where: { eventId, memberId },
			relations: { member: true, event: { attendees: true } },
			withDeleted: true,
		});
	}

	async createEventAttendee(
		eventId: number,
		memberId: number,
		data: Pick<EventAttendee, "type"> & Partial<Pick<EventAttendee, "position">>,
	) {
		const existing = await this.eventAttendeesRepository.exists({ where: { eventId, memberId } });
		if (existing) {
			await this.eventAttendeesRepository.update({ eventId, memberId }, data);
			return;
		}

		const role = await this.getMemberRole(memberId);

		await this.eventAttendeesRepository.save({ ...data, role, eventId, memberId });
	}

	private async getMemberRole(memberId: number): Promise<MemberRoles> {
		const member = await this.eventAttendeesRepository.manager.findOne(Member, {
			where: { id: memberId },
			select: { id: true, role: true },
		});
		if (!member) throw new MemberNotFoundError(memberId);
		return member.role;
	}

	async updateEventAttendee(eventId: number, memberId: number, data: Partial<EventAttendee>) {
		await this.eventAttendeesRepository.update({ eventId, memberId }, data);
	}

	async setEventLeadersOrder(eventId: number, memberIds: number[]) {
		await this.eventAttendeesRepository.manager.transaction(async (t) => {
			for (const [position, memberId] of memberIds.entries()) {
				await t.update(EventAttendee, { eventId, memberId, type: EventAttendeeType.leader }, { position });
			}
		});
	}

	async deleteEventAttendee(eventId: number, memberId: number) {
		await this.eventAttendeesRepository.delete({ eventId, memberId });
	}

	async getEventExpenses(id: number) {
		const q = this.eventExpensesRepository
			.createQueryBuilder("expenses")
			.where("expenses.event_id = :id", { id })
			.leftJoinAndSelect("expenses.event", "events")
			.leftJoinAndSelect("events.attendees", "attendees", "attendees.type = :type", { type: "leader" })
			.select(["expenses", "events.id", "attendees"])
			.withDeleted();

		return q.getMany();
	}

	async getEventExpense(eventId: number, expenseId: number) {
		return this.eventExpensesRepository.findOne({
			where: { eventId, id: expenseId },
			relations: { event: { attendees: true } },
			withDeleted: true,
		});
	}

	async createEventExpense(eventId: number, data: Partial<EventExpense>) {
		return this.eventExpensesRepository.save({ ...data, eventId });
	}

	async updateEventExpense(eventId: number, expenseId: number, data: Partial<EventExpense>) {
		this.eventExpensesRepository.update({ eventId, id: expenseId }, data);
	}

	async deleteEventExpense(eventId: number, expenseId: number) {
		await this.eventExpensesRepository.delete({ eventId, id: expenseId });
	}
}
