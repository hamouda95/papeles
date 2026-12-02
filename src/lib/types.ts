export type TravelMode = 'avion' | 'ferry' | 'train' | 'bus' | 'voiture';

export type RequestStatus = 'en_attente' | 'acceptee' | 'refusee' | 'annulee' | 'remise' | 'livree';

export type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  initials: string;
  verified: boolean;
};

export type Trip = {
  id: string;
  from_city: string;
  from_country: string;
  to_city: string;
  to_country: string;
  travel_date: string; // AAAA-MM-JJ
  departure_time: string | null; // HH:MM:SS (facultatif)
  mode: TravelMode;
  flight_number: string | null;
  capacity_pages: number;
  notes: string | null;
  status: 'ouvert' | 'complet' | 'annule';
};

export type TripSearchRow = Omit<Trip, 'flight_number' | 'status'> & {
  traveler_initials: string;
  traveler_verified: boolean;
  is_mine: boolean;
  traveler_rating?: number | null; // moyenne des avis (1 décimale)
  traveler_reviews?: number;
  traveler_deliveries?: number;
  traveler_since?: string;
  my_request_status?: 'en_attente' | 'acceptee' | 'remise' | null;
};

export type Message = {
  id: string;
  request_id: string;
  author_id: string;
  body: string | null;
  photo_path: string | null;
  attachment_path: string | null;
  attachment_type: 'pdf' | 'audio' | null;
  attachment_name: string | null;
  attachment_size: number | null;
  attachment_duration_ms: number | null;
  attachment_deleted_at: string | null;
  photo_deleted_at?: string | null;
  is_system: boolean;
  created_at: string;
};

export type MyRequestRow = {
  id: string;
  trip_id: string;
  description: string;
  pages: number;
  status: RequestStatus;
  created_at: string;
  direction: 'envoyee' | 'recue';
  from_city: string;
  to_city: string;
  travel_date: string;
  mode: TravelMode;
  counterpart_name: string;
  counterpart_verified: boolean;
  meeting_place: string | null;
  meeting_at: string | null;
  meeting_proposed_by_me: boolean | null;
  meeting_confirmed: boolean;
  departure_time?: string | null; // HH:MM:SS
  trip_status?: 'ouvert' | 'complet' | 'annule';
  updated_at?: string;
  counterpart_rating?: number | null;
  counterpart_reviews?: number;
  counterpart_deliveries?: number;
  my_review_rating?: number | null;
  counterpart_blocked?: boolean;
  last_message_at?: string | null;
  unread_count?: number;
  last_message?: string | null;
  recipient_name?: string | null;
  final_city?: string | null;
  deliver_by?: string | null;
  message?: string | null;
  counterpart_since?: string;
};

export type TripAlert = {
  id: string;
  from_country: string | null;
  from_city: string | null;
  to_city: string | null;
  to_country: string;
  created_at: string;
};

export type MyStats = {
  rating: number | null;
  reviews: number;
  deliveries: number;
  member_since: string;
};

export type IdentityCheck = {
  id: string;
  status: 'en_attente' | 'validee' | 'refusee';
  reason: string | null;
  created_at: string;
};
