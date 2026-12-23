# How the Web works: verified facts

Checked 2026-12-23. Each item gives the claim as the text uses it, the source and a quote copied from it. "measured"
means our own measurement from a connection in Vilnius on 23 December 2026 (commands and outputs below);
"derived" means arithmetic on sourced numbers. cds.cern.ch shows a bot check to scripts, so the CERN records there
(the scans of the proposals, the 1993 statement) were not opened; the home.cern pages that describe them are cited
instead. The items are numbered as the comments above the step bodies in scene.yaml cite them.

Sources, short names used below (the manifest lists 20 of them; Scienced takes no more):

- CERN birth: CERN, "The birth of the Web". https://home.cern/science/computing/the-birth-of-the-web/
- CERN short: CERN, "A short history of the Web". https://home.cern/science/computing/the-birth-of-the-web/short-history-web/
- CERN 30: CERN, "30 years of a free and open Web" (2023). https://home.cern/30-years-free-and-open-web/
- Web@30: CERN, "Web@30: Web history" (2019). https://web30.web.cern.ch/web-history.html
- Proposal: T. Berners-Lee, "Information Management: A Proposal", CERN, March 1989 (W3C's copy). https://www.w3.org/History/1989/proposal.html
- CG 2012: M. Froumentin, "Vague but exciting…", W3C Web History Community Group, 30 Oct 2012. https://www.w3.org/community/webhistory/2012/10/30/vague-but-exciting/
- FAQ: T. Berners-Lee, "Frequently asked questions", W3C. https://www.w3.org/People/Berners-Lee/FAQ.html
- CHM: Computer History Museum, "NeXT Cube CPU", catalog no. 102626734. https://www.computerhistory.org/collections/catalog/102626734
- ISOC: B. M. Leiner et al., "Brief History of the Internet", Internet Society. https://www.internetsociety.org/internet/history-internet/brief-history-internet/
- RFC 791 (IP, 1981), RFC 894 (IP over Ethernet, 1984), RFC 9293 (TCP, 2022), RFC 3986 (URI, 2005), RFC 1034 (DNS, 1987), RFC 9846 (TLS 1.3, July 2026, which obsoletes RFC 8446 of 2018): https://www.rfc-editor.org/rfc/rfcNNNN
- PI1463: Corning, "SMF-28e+ Optical Fiber", product information PI1463 (July 2025). https://www.corning.com/media/worldwide/coc/documents/Fiber/product-information-sheets/PI-1463-AEN.pdf
- PGS067: Corning, "Gel-free loose tube optical fiber cables for outdoor applications", generic specification PGS067, Rev. 7 (Nov 2026). https://www.corning.com/catalog/coc/documents/generic-specifications/PGS067.pdf
- Almanac 2025: HTTP Archive, "Web Almanac 2025: Page Weight". https://almanac.httparchive.org/en/2025/page-weight
- Bozkurt 2017: I. N. Bozkurt et al., "Why Is the Internet so Slow?!", PAM 2017. https://doi.org/10.1007/978-3-319-54328-4_13
- RIPE: RIPE Database, inetnum 192.65.184.0/24. https://apps.db.ripe.net/db-web-ui/query?searchtext=192.65.184.0
- Also read, not in the manifest's list: W3C "A Little History of the World Wide Web" (https://www.w3.org/History.html), CERN "Licensing the Web", RFC 801, RFC 8200, RFC 9110/9112, RFC 9849, Corning PI1424 (SMF-28 Ultra), Singla et al. HotNets 2014, root-servers.org, IANA's .ch record. Where an item rests on one of these alone, it says so.

## The measurement (23 December 2026, a connection in Vilnius)

- `curl -w` on http://info.cern.ch/hypertext/WWW/TheProject.html, three runs: name lookup 3.3–14.5 ms, connection open 42.9–57.8 ms, first byte 84.3–101.3 ms, last byte 84.3–101.3 ms; status 200, 2217 bytes. The fastest run: lookup 3.3 ms, connect 42.9 ms, first and last byte 84.3 ms.
- Response headers (233 bytes): `HTTP/1.1 200 OK`, `Server: Apache`, `Last-Modified: Thu, 03 Dec 1992 08:37:20 GMT`, `Content-Length: 2217`, `Content-Type: text/html`.
- `ping` 10 packets to 188.184.67.127: 9 returned, round trip 41.25 / 41.95 / 43.36 ms (min / mean / max). An earlier run of 5: 41.2 / 41.9 / 42.6 ms.
- `tracepath -n` to 188.184.67.127: hop 1 is the computer's own virtual network (WSL), not a router on the way; hops 2 to 14 answered (13 routers); hops 13 and 14 are in 192.65.184.0/24; hops 15 to 25 gave no reply. The other hops' owners were not looked up and are not named.
- Name lookup (getent and DNS over HTTPS): info.cern.ch is a CNAME of webafs902.cern.ch (TTL 900 s), 188.184.67.127 and 2001:1458:201:a4::100:1a0.
- 192.0.2.10, drawn as the laptop's address, is from 192.0.2.0/24, reserved for documentation (RFC 5737); the laptop's real address is not shown.

## a-link

1. The address of the first web page is http://info.cern.ch/hypertext/WWW/TheProject.html; CERN serves it.
   source: CERN birth. quote: "info.cern.ch was the address of the world's first website and Web server, running on a NeXT computer at CERN. The first Web page address was http://info.cern.ch/hypertext/WWW/TheProject.html"
   measured: the address answers 200 OK (above).
2. The page served today is the version of 3 December 1992, not the 1990 one (Last-Modified, above); the text calls it "the address of the first web page", not "the page of 1990". The page with the link on the laptop's screen (example.org) is the model's: example.org is reserved for examples (RFC 2606).

## the-address

3. A URL's parts: scheme, authority (here the host), path.
   source: RFC 3986, §3. quote: "The generic URI syntax consists of a hierarchical sequence of components referred to as the scheme, authority, path, query, and fragment." §3.2: "authority = [ userinfo "@" ] host [ ":" port ]".
4. Berners-Lee had defined HTML, HTTP and URLs by the end of 1990.
   source: Web@30. quote: "By Christmas 1990, Sir Berners-Lee had defined the Web's basic concepts, the html, http and URL, and he had written the first browser/editor and server software."
   "HyperText Transfer Protocol" is the expansion of http (RFC 9110, title "HTTP Semantics"; Web@30 uses "http").

## the-name

5. Names in the DNS form a tree from the root; a resolver follows referrals from server to server.
   source: RFC 1034, §3.1. quote: "The domain name space is a tree structure. ... One label is reserved, and that is the null (i.e., zero length) label used for the root." §2.4: "RESOLVERS are programs that extract information from name servers in response to client requests. ... or pursue the query using referrals to other name servers."
6. The answer carries a time to live; info.cern.ch's is 900 s = 15 minutes.
   source: RFC 1034, §3.6. quote: "TTL ... is primarily used by resolvers when they cache RRs. The TTL describes how long a RR can be cached before it should be discarded."
   measured: CNAME TTL 900 (dns.google, 23 Dec 2026).
7. info.cern.ch's addresses: 188.184.67.127 and 2001:1458:201:a4::100:1a0. measured (above).
8. DNS was first described in 1983; its present rules date from 1987. source: RFC 1034, header: "P. Mockapetris ... Obsoletes: RFCs 882, 883, 973 ... November 1987"; §2: the system "was described in [RFC-882, RFC-883]" (RFC 882 and 883 are dated November 1983).
   The resolver being run by the home network or the provider is the usual set-up, not a measurement of this connection's (the model's wording; RFC 1034 §2.4 defines the resolver's role).

## packets

9. An IP header holds the source and destination addresses, a time to live lowered by each router, and the protocol inside.
   source: RFC 791, §3.1. quote: "Time to Live: 8 bits ... If this field contains the value zero, then the datagram must be destroyed. ... every module that processes a datagram must decrease the TTL by at least one ... The intention is to cause undeliverable datagrams to be discarded"; "Protocol: 8 bits"; "Source Address: 32 bits"; "Destination Address: 32 bits".
10. TCP numbers the bytes, so the far end can put them in order and have lost ones sent again.
   source: RFC 9293, §2.2. quote: "TCP reliability consists of detecting packet losses (via sequence numbers) and errors (via per-segment checksums), as well as correction via retransmission."
11. On Ethernet a packet is at most 1500 bytes.
   source: RFC 894. quote: "the maximum length of an IP datagram sent over an Ethernet is 1500 octets." measured: tracepath reports "pmtu 1500".
12. The answer is 2450 bytes (233 of headers, 2217 of page): two packets. measured (headers above). The split drawn, 1460 and 990 bytes, is derived (1500 − 20 IP − 20 TCP = 1460 bytes a packet with no TCP options); the real split depends on the TCP options the two ends agree on. The packets' look, the ports (51234 is an example) and the colours are the model's.

## a-connection

13. TCP opens a connection with SYN, SYN-ACK, ACK.
   source: RFC 9293, §3.5. quote: "The "three-way handshake" is the procedure used to establish a connection." (Figure 6: SYN; SYN,ACK; ACK.)
14. Round trip Vilnius to info.cern.ch 41.9 ms (mean of 10 pings); "about 21 ms each way" is derived, half the round trip (the text says so; the two ways need not be equal). measured.
15. TCP: RFC 793 (September 1981), replaced by RFC 9293 (August 2022). source: RFC 9293 header: "Obsoletes: 793". The diagram's times are the measured ones; the request is drawn leaving 0.6 ms after the ACK and the second answer packet 0.8 ms after the first, the model's spacing.

## routers

16. A router forwards each packet by its destination address. source: FAQ. quote: "each computer would figure out which cable to send it down next so that it would get to its destination. That's what the Internet does."
17. 13 routers answered; the last two in 192.65.184.0/24, which is CERN's; those further on did not answer. measured; source: RIPE. quote: "netname CERN-EN", "descr E513-E routers", "descr CERN - European Organization for Nuclear Research".
18. Vilnius (54.687 N, 25.280 E) to CERN, Meyrin (46.234 N, 6.053 E): 1645 km. derived: haversine on a sphere of 6371 km, 1645.4 km (on the WGS84 ellipsoid, 1649.1 km). The row of routers, their spacing and their look are the model's.

## the-cable

19. Gel-free loose-tube cable: buffer tubes 2.5 mm across, up to 12 fibres a tube, stranded round a glass-reinforced plastic rod that takes the tensile load, a polyethylene jacket with carbon black.
   source: PGS067. quotes: "The nominal outer diameter of the buffer tube shall be 2.5 mm."; "Each buffer tube shall contain up to 12 fibers."; "The central member shall consist of a dielectric, glass reinforced plastic (GRP) rod ... to provide tensile strength and prevent buckling."; "All tensile strength shall be provided by the central member."; "Non-armored cables shall be sheathed with polyethylene (PE). The minimum nominal jacket thickness shall be 1.3 mm. ... shall contain carbon black".
20. Fibres and tubes in the TIA-598 order: blue, orange, green, brown, slate, white, red, black, yellow, violet, rose, aqua.
   source: PGS067, 3.5: "in accordance with TIA/EIA-598-D, "Optical Fiber Cable Color Coding."" The order: Corning AEN 29 table "1 Blue, 2 Orange, 3 Green, 4 Brown, 5 Slate, 6 White, 7 Red, 8 Black, 9 Yellow, 10 Violet, 11 Rose, 12 Aqua".
21. The fibres lie loose so the glass is not strained. The text's reason is the purpose of a loose tube; PGS067 says the fibres "shall be placed inside a loose buffer tube" and the tubes are "stranded ... using the reverse oscillation, or "S-Z", stranding process". The model's own: six tubes, the jacket's thickness (1.5 mm at life size), the cable's diameter (10.8 mm at life size), 20 times life size, which fibres are drawn fanned out.

## the-fibre

22. Core 8.2 µm, cladding 125 µm, coating 242 µm.
   source: PI1463. quotes: "Core Diameter 8.2 µm"; "Cladding Diameter 125.0 ± 0.7 µm"; "Coating Diameter 242 ± 5 µm". (SMF-28 Ultra, PI1424, gives the same cladding and coating and a mode field diameter of 10.4 ± 0.5 µm at 1550 nm, the size the pulses are drawn at.)
23. Group index 1.4679 at 1550 nm: about 204 000 km/s, 4.9 µs a km, two thirds of c. source: PI1463. quote: "Effective Group Index of Refraction (neff) ... 1550 nm: 1.4679". derived: 299 792.458 / 1.4679 = 204 232 km/s; 1.4679 / c = 4.896 µs/km.
24. Along 1645 km: 8.06 ms. derived (1645.4 km × 4.896 µs/km).
25. Loss at most 0.20 dB/km at 1550 nm; after 100 km 20 dB, 1 % left. source: PI1463, "Maximum Attenuation ... 1550 ≤ 0.20" (dB/km). derived: 10^(−20/10) = 0.01. That long links need amplifiers is the consequence the text draws; no single spacing is stated. The core's higher refractive index guiding the light is the definition of a step-index single-mode fibre; PI1463 calls it "single-mode" and gives the mode field. Drawn at 1000 times life size: the model's; the pulses' length and spacing are the model's.

## the-server

26. The request line and the answer's status line and headers: measured (above); the request line's form is RFC 9112's ("GET /pub/WWW/TheProject.html HTTP/1.1" is its own example).
27. 2217 bytes of HTML. measured.
28. Last changed 3 December 1992 (Last-Modified). measured. The rack, its servers and their lights are the model's; CERN does not say what machine webafs902.cern.ch is.

## the-page

29. The first page is one file: TheProject.html has no images, style sheets or scripts. measured (the HTML has only text and <A HREF> links).
30. The median mobile page made 72 requests in July 2025 (home and inner pages together).
   source: Almanac 2025. quote: "The median page makes 77 requests on desktop and 72 on mobile."
31. The median mobile home page: about 2.6 MB. source: Almanac 2025. quote: "The median mobile home page is 2.6 MB, growing 8.4% from 2.4 MB in 2024." (The chapter also gives 2,362 KB and 2,559 KB elsewhere; "about 2.6 MB" is the sentence's own.) derived: 2.6 MB / 2217 B ≈ 1170. The page's look, the file names and the mix (1 HTML, 7 style sheets, 22 scripts, 19 images, 23 others: 72 in all) are the model's; the Almanac's split by kind is in bytes, not requests.

## how-long

32. Request to last byte 84 ms (fact box: fastest of three runs; the others 87 and 101 ms); the body says "about 85 ms", as the two round trips measured within that run are 39.6 and 41.4 ms (connect 42.9 ms after a 3.3 ms lookup; first byte 41.4 ms later). The name 3 ms (cached). measured. A second reader's run from the same place on the same day: round trips 41.7 and 43.9 ms.
33. Two round trips: the handshake, then request and answer. measured: connect at 42.9 ms, first byte 41.4 ms later.
34. Straight fibre: 16.1 ms there and back (derived, 2 × 8.06 ms); measured round trip 41.9 ms.
35. A large study: the fastest ping on a path typically about 3 times c-latency (light in vacuum along the great circle), about 4 times from home connections; ours 3.8 times (a mean of 10 pings, not a minimum; the minimum, 41.25 ms, gives 3.76).
   source: Bozkurt 2017. quotes: "The TCP handshake (counting only the SYN and SYN-ACK) and the minimum ping time are 3.2 times and 3.1 times inflated in the median."; §3.7: "4.1 times in the median over the volunteer-runs, compared to 3 times over PlanetLab" (the volunteer runs are from home connections). Also: "even for cities directly connected by fiber conduits, the mean conduit's latency was in the median more than 2× worse than the line-of-sight latency." derived: c-latency Vilnius–CERN round trip 2 × 1645.4 km / c = 10.98 ms; 41.9 / 10.98 = 3.8.
   "Cables do not follow the shortest line": Bozkurt 2017 (above); Singla et al. 2014, "fiber lengths are usually 1.5-2× larger than road distances" (read, not in the manifest).

## encryption

36. TLS 1.3: key shares, the same secret computed on both sides, a certificate that ties the server's name to a key and a signature over the handshake with that key, then encrypted and authenticated data.
   source: RFC 9846 (July 2026), which obsoletes RFC 8446 ("This document obsoletes RFC 8446, which specified TLS 1.3.") and keeps its handshake; the quotes are RFC 8446's, §2: "the client sends the ClientHello ... a set of Diffie-Hellman key shares"; "the ServerHello contains a "key_share" extension with the server's ephemeral Diffie-Hellman share"; "Certificate"; "CertificateVerify: A signature over the entire handshake using the private key corresponding to the public key in the Certificate message."; §1: "Integrity: Data sent over the channel after establishment cannot be modified by attackers without detection." That the shared secret itself is never sent is how (EC)DHE works (each side sends only its public share).
37. One extra round trip: RFC 8446 calls the full handshake the "1-RTT handshake" (§2.3: "the 0-RTT data is just added to the 1-RTT handshake in the first flight"). Over TCP it comes after TCP's handshake (item 13), so a first https fetch takes about three round trips.
38. Still visible: addresses, sizes, timing. source: RFC 8446 §1: "TLS does not hide the length of the data it transmits". The addresses are in the IP header (RFC 791), outside TLS. The site's name: "usually" visible, as the ClientHello carries it in the server_name extension before any key exists (RFC 9846 §4.2 lists server_name among the ClientHello's extensions; RFC 9849, Encrypted Client Hello, read, not in the manifest: "The plaintext Server Name Indication (SNI) extension in ClientHello messages, which leaks the target domain"). The ciphertext drawn is random hex digits of the model; info.cern.ch itself is shown with http: on 23 Dec 2026 its https certificate had expired (openssl, notAfter 24 Nov 2026).

## internet-and-web

39. The internet: a network of networks, cables and computers, moving packets. source: FAQ. quote: "The Internet ('Net) is a network of networks. Basically it is made from computers and cables."
40. ARPANET 1969; TCP/IP on 1 January 1983. source: ISOC. quotes: "by the end of 1969, four host computers were connected together into the initial ARPANET"; "the transition of the ARPANET host protocol from NCP to TCP/IP as of January 1, 1983."
41. E-mail and file transfer before the Web. source: FAQ. quote: "electronic mail, for example, was around long before the global hypertext system I invented"; CERN short: "(the rest was remote access, e-mail and file transfer)" (of 1993's traffic).
42. The quotation. source: FAQ. quote: "On the Net, the connections are cables between computers; on the Web, connections are hypertext links." The layout of routers, pages and links and the kinds of packets drawn are the model's.

## cern-1989

43. March 1989, "Information Management: A Proposal", about keeping track of information on large projects. source: Proposal. quotes: "Information Management: A Proposal / Tim Berners-Lee, CERN / March 1989, May 1990"; "Many of the discussions of the future at CERN and the LHC era end with the question - 'Yes, but how will we ever keep track of such a large project?'"; "derives a solution based on a distributed hypertext system."
44. Sendall's note; the text calls him Berners-Lee's boss, as the sources do. source: CG 2012. quote: "handwritten annotations, like "Vague but exciting…" ... Anita [Hollier] tells me they're from Mike Sendall, Tim's boss at the time." The note is drawn at the top of the title page; where it is on the original was not seen (the scan is on CDS).
45. A formal proposal to CERN's management, with Robert Cailliau, November 1990. source: Web@30: "In November 1990, Sir Tim Berners-Lee, together with CERN colleague, Robert Cailliau, submitted a formal management proposal for 'WorldWideWeb: Proposal for a HyperText Project'." CERN short: "Together with Belgian systems engineer Robert Cailliau, it was formalised as a management proposal in November 1990." (W3C's copy is dated 12 November 1990.)
46. By the end of 1990 the first server and browser, also an editor, on the NeXT; the label. source: CERN short. quotes: "By the end of 1990, Tim Berners-Lee had the first Web server and browser up and running at CERN"; "the computer had a hand-written label in red ink: "This machine is a server. DO NOT POWER IT DOWN!!""; "included the ability to modify pages from directly inside the browser – the first Web editing capability."
47. A black cube 30 cm on a side. source: CHM. quote: "Dimension 12w x 12h x 12l (in) 30.48w x 30.48h x 30.48l (cm)". The model's own: the sticker set in Noto Sans Mono (the original is handwritten), its place on the case, the case's ribs, the proposal drawn as a title page with a sketch of bubbles (not a copy of the page; no CERN number on it). The step's text says that the proposal, the note and the label are drawings and that only their words are quoted.

## free-to-all

48. The first website, info.cern.ch, on the NeXT. source: CERN birth (item 1's quote).
49. 30 April 1993, public domain, the quoted sentence; signed by Hoogland and Weber. (The text does not name the parts released; they were the line-mode browser, the server and the library, not the NeXT browser of cern-1989.) source: CERN 30. quotes: "The release of the World Wide Web was launched by an internal document, addressed "to whom it may concern" and signed by Hoogland and Weber. ... "CERN relinquishes all intellectual property rights to this code, both source and binary form, and permission is granted for anyone to use, duplicate, modify and redistribute it.""; CERN birth: "On 30 April 1993, CERN put the World Wide Web software in the public domain." The three parts: CERN "Licensing the Web": "the basic line-mode client, the basic server and the library of common code" (read, not in the manifest). The page drawn (its layout, its lettering, where the signatures stand) is the model's, not a copy of the statement; the step's text says so.
50. From 1994 an open licence, CERN keeping the copyright. source: CERN 30. quote: "in 1994, the next version of the software was released under an open source licence, as opposed to a public domain release. This meant that CERN still retained the copyright".
51. Berners-Lee to MIT, W3C, October 1994. source: Web@30. quote: "1994, Sir Tim Berners-Lee founded the World Wide Web Consortium (W3C) - at the Massachusetts Institute of Technology laboratory for computer science - in collaboration with CERN". The month: W3C "W3C history": "In October 1994, Sir Tim Berners-Lee founded the World Wide Web Consortium" (read, not in the manifest). The statement's page as drawn is the model's: its words are the ones CERN quotes, its layout is not a copy.

51b. In 1994, 10 000 servers and 10 million users. source: Web@30. quote: "1994, the Web had 10,000 servers - of which 2000 were commercial - and 10 million users."

## What the model does not claim

- Not the day of the first website (sources say "by the end of 1990", "by Christmas 1990"), nor which NeXT model CERN had.
- Not that the page served today is the 1990 page.
- Not the route of the cables between Vilnius and CERN, nor who runs the routers on the way.
- Not a share of pages using https (no source read).
