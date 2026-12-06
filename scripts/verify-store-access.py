import json
import os
import re
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


class RejectRedirects(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, url):
        return None


def verify():
    token = os.environ.get("CWS_TOKEN")
    publisher = os.environ.get("CWS_PUBLISHER_ID", "")
    item = os.environ.get("CWS_ITEM_ID", "")
    if not token:
        raise SystemExit("Chrome Web Store access token is missing.")
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", publisher) or not re.fullmatch(r"[a-p]{32}", item):
        raise SystemExit("Check CWS_PUBLISHER_ID and CWS_ITEM_ID in the production environment.")

    request = Request(
        f"https://chromewebstore.googleapis.com/v2/publishers/{publisher}/items/{item}:fetchStatus",
        method="GET",
        headers={"Authorization": f"Bearer {token}", "User-Agent": "lc-zen-mode-release"},
    )
    try:
        with build_opener(RejectRedirects()).open(request, timeout=30) as response:
            status = json.load(response)
    except HTTPError as error:
        raise SystemExit(f"Chrome Web Store fetchStatus returned HTTP {error.code}.") from None
    except (URLError, TimeoutError):
        raise SystemExit("Chrome Web Store fetchStatus could not reach the API.") from None
    except ValueError:
        raise SystemExit("Chrome Web Store fetchStatus returned an invalid response.") from None

    if not isinstance(status, dict) or status.get("itemId") != item:
        raise SystemExit("Chrome Web Store fetchStatus did not return the configured item.")
    print("Verified read-only access to the configured Chrome Web Store item.")


if __name__ == "__main__":
    verify()
