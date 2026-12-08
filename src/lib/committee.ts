import type { CommitteePost } from "@/lib/data/types";

/**
 * The core committee of Jat Samaj Najafgarh, from the board at the Bhawan.
 * Fixed in code on purpose: it is not read from or editable in the database
 * (the old `committee` table and its admin page are no longer used).
 * To change it, edit this list and deploy.
 *
 * Phone numbers on the board are personal mobiles and are left out until each
 * office-bearer agrees to show theirs.
 *
 * postRank orders the list; ranks 1–3 are the large cards on /committee.
 */
export const CORE_COMMITTEE: readonly CommitteePost[] = [
  post(1, "अध्यक्ष", "President", "Ranbir Singh Gahlot", "रणबीर सिंह गहलोत"),
  post(2, "वरिष्ठ उपाध्यक्ष", "Sr. Vice President", "Om Parkash Sehrawat", "ओम प्रकाश सहरावत"),
  post(3, "उपाध्यक्ष", "Vice President", "Sewa Singh Dalal", "सेवा सिंह दलाल"),
  post(4, "महासचिव", "General Secretary", "Jagbir Singh", "जगबीर सिंह"),
  post(5, "सचिव", "Secretary", "Jagbir Gahlot", "जगबीर गहलोत"),
  post(6, "कोषाध्यक्ष", "Treasurer", "Pankaj Shokeen", "पंकज शौकीन"),
  post(7, "उप-कोषाध्यक्ष", "Vice Treasurer", "Dilbag Drall", "दिलबाग डराल"),
  post(8, "लेखा परीक्षक", "Auditor", "Bijender Chhikara", "बिजेंद्र छिकारा"),
  post(9, "मीडिया प्रभारी", "Media In-Charge", "Vijay Dhankhar", "विजय धनखड़"),
];

/** The three shown on the home page: President, General Secretary, Treasurer. */
export const COMMITTEE_LEADERS = CORE_COMMITTEE.filter((c) => [1, 4, 6].includes(c.postRank));

function post(rank: number, postHi: string, postEn: string, name: string, nameHi: string): CommitteePost {
  return { id: `core-${rank}`, postRank: rank, postHi, postEn, name, nameHi, fatherName: "", termLabel: "", phonePublic: false };
}
