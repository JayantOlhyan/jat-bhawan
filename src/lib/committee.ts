import type { CommitteePost } from "@/lib/data/types";

/**
 * The core committee of Jat Samaj Najafgarh, from the board at the Bhawan.
 * Fixed in code on purpose: it is not read from or editable in the database
 * (the old `committee` table and its admin page are no longer used).
 * To change it, edit this list and deploy.
 *
 * Phone numbers are the ones printed on the board. The General Secretary's
 * number is left out on request.
 *
 * Photos: put a square photo at public/committee/core-<rank>.webp (e.g.
 * core-1.webp for the President). The page picks it up at build time; without
 * one a neutral portrait figure is shown.
 *
 * postRank orders the list; ranks 1–3 are the large cards on /committee.
 */
export const CORE_COMMITTEE: readonly CommitteePost[] = [
  post(1, "अध्यक्ष", "President", "Ranbir Singh Gahlot", "रणबीर सिंह गहलोत", "9717871267"),
  post(2, "वरिष्ठ उपाध्यक्ष", "Sr. Vice President", "Om Parkash Sehrawat", "ओम प्रकाश सहरावत", "9212402230"),
  post(3, "उपाध्यक्ष", "Vice President", "Sewa Singh Dalal", "सेवा सिंह दलाल", "9654880908"),
  post(4, "महासचिव", "General Secretary", "Jagbir Singh (Jaggu)", "जगवीर सिंह (जग्गू)"),
  post(5, "सचिव", "Secretary", "Jagbir Gahlot", "जगवीर गहलोत", "9868816792"),
  post(6, "कोषाध्यक्ष", "Treasurer", "Pankaj Shokeen", "पंकज शौकीन", "9990029999"),
  post(7, "उपकोषाध्यक्ष", "Vice Treasurer", "Dilbag Drall", "दिलबाग दराल", "9717314440"),
  post(8, "ऑडिटर", "Auditor", "Bijender Chhikara", "बिजेंदर छिकारा", "9711234040"),
  post(9, "मीडिया प्रभारी", "Media In-Charge", "Vijay Dhankhar", "विजय धनखड़", "9212645657"),
];

/** The three shown on the home page: President, General Secretary, Treasurer. */
export const COMMITTEE_LEADERS = CORE_COMMITTEE.filter((c) => [1, 4, 6].includes(c.postRank));

function post(rank: number, postHi: string, postEn: string, name: string, nameHi: string, phone?: string): CommitteePost {
  return { id: `core-${rank}`, postRank: rank, postHi, postEn, name, nameHi, fatherName: "", termLabel: "", phone, phonePublic: !!phone };
}
