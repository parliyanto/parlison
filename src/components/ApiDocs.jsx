import React from "react";

const ID = "<blobId>";

export default function ApiDocs() {
  const base = window.location.origin;
  const json = `-H "Content-Type: application/json"`;
  const endpoints = [
    {
      title: "POST /api/jsonBlob",
      text: "Stores the JSON in the request body as a new blob. Returns 201, and the Location header holds the new blob's URL.",
      example: `curl -i -X POST ${json} -d '{"people":["bill","steve"]}' ${base}/api/jsonBlob`,
    },
    {
      title: `GET /api/jsonBlob/${ID}`,
      text: "Returns the stored JSON with status 200.",
      example: `curl -i ${base}/api/jsonBlob/${ID}`,
    },
    {
      title: `PUT /api/jsonBlob/${ID}`,
      text: "Replaces the stored JSON with the request body. Returns 200 and the new JSON.",
      example: `curl -i -X PUT ${json} -d '{"people":["fred"]}' ${base}/api/jsonBlob/${ID}`,
    },
    {
      title: `DELETE /api/jsonBlob/${ID}`,
      text: "Deletes the blob. Returns 200.",
      example: `curl -i -X DELETE ${base}/api/jsonBlob/${ID}`,
    },
    {
      title: "Titles",
      text: "Send the X-jsonblob-title header, percent-encoded, with POST or PUT to set a title of up to 100 characters. GET returns it in the same header. To read the details of several blobs, list up to 100 ids.",
      example: `curl -X PUT ${json} -H "X-jsonblob-title: Store%20products" -d '{}' ${base}/api/jsonBlob/${ID}\ncurl "${base}/api/jsonBlob?ids=${ID},${ID}"`,
    },
    {
      title: "Custom URLs",
      text: "GET, PUT and DELETE accept any path under /api/ that contains the blob id. You can also leave the id out of the path and send it in the X-jsonblob header.",
      example: `curl ${base}/api/company/${ID}/employees\ncurl -H "X-jsonblob: ${ID}" ${base}/api/company/employees`,
    },
  ];

  return (
    <main className="docs">
      <h1>API</h1>
      <p>
        No account or key is needed. Anyone who has a blob's id can read, change and delete it, so
        do not store secrets.
      </p>
      {endpoints.map((e) => (
        <section key={e.title}>
          <h2>{e.title}</h2>
          <p>{e.text}</p>
          <pre>{e.example}</pre>
        </section>
      ))}
      <section>
        <h2>Errors</h2>
        <p>
          <code>400</code> invalid JSON, <code>404</code> no such blob, <code>413</code> larger than
          1 MB, <code>429</code> too many requests. Each visitor can make 300 reads and 30 writes per
          minute. Requests from other websites are allowed (CORS).
        </p>
      </section>
    </main>
  );
}
